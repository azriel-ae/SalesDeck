import "server-only";
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import type { Role, SessionUser } from "./session";
import { dashboardPassword, dashboardUsername } from "./session";

/**
 * Accounts. SalesDeck's own user table, disimpan di Drivebase lewat REST
 * API (/api/v1) memakai API key project (db_live_...). Tidak ada koneksi
 * Postgres langsung.
 *
 * - API key ada (DRIVEBASE_API_KEY, atau db_live_... yang ditempel di
 *   DATABASE_URL) → akun disimpan di tabel `sd_users` pada Drivebase.
 * - API key tidak ada → satu akun dari env (SALESDECK_USERNAME/PASSWORD)
 *   dan manajemen akun dinonaktifkan di UI.
 */

export interface UserRecord {
  id: string;
  username: string;
  role: Role;
  createdAt: string;
  lastLogin: string | null;
}

export class UsersError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export type UsersMode = "db" | "env";

export function usersMode(): UsersMode {
  return apiKey() ? "db" : "env";
}

// ---------------------------------------------------------------------------
// Password hashing — node:crypto scrypt, no external dependency.
// Format: scrypt:<salt-hex>:<hash-hex>
// ---------------------------------------------------------------------------

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const salt = parts[1];
  const expected = Buffer.from(parts[2], "hex");
  const actual = scryptSync(password, salt, expected.length);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

// ---------------------------------------------------------------------------
// Drivebase REST client
// ---------------------------------------------------------------------------

const TABLE = "sd_users";

function clean(v: string | undefined): string {
  return (v ?? "").trim().replace(/^['"`]+|['"`]+$/g, "").trim();
}

/** API key project Drivebase. Boleh lewat DRIVEBASE_API_KEY, atau
 *  db_live_... yang sudah terlanjur ditempel di DATABASE_URL. */
function apiKey(): string {
  const explicit = clean(process.env.DRIVEBASE_API_KEY);
  if (explicit) return explicit;
  const legacy = clean(process.env.DATABASE_URL).replace(/^DATABASE_URL\s*=\s*/i, "");
  return /^db_live_/.test(legacy) ? legacy : "";
}

/** DRIVEBASE_URL boleh root (https://x.vercel.app) atau sudah .../api/v1. */
function apiBase(): string {
  const root = clean(process.env.DRIVEBASE_URL)
    .replace(/\/+$/, "")
    .replace(/\/(api\/)?v1$/i, "");
  if (!root) throw new UsersError("DRIVEBASE_URL belum diisi", 503);
  return `${root}/api/v1`;
}

function dbName(): string {
  return clean(process.env.SALESDECK_DB_NAME) || "SalesDeck";
}

interface Envelope<T> {
  success?: boolean;
  data?: T;
  meta?: { total_matched?: number; has_more?: boolean };
  error?: { code?: string; message?: string };
}

class DrivebaseHttpError extends UsersError {
  code: string;
  constructor(message: string, status: number, code: string) {
    super(message, status);
    this.code = code;
  }
}

async function call<T>(
  method: string,
  path: string,
  opts: { query?: Record<string, string>; body?: unknown } = {},
): Promise<Envelope<T>> {
  const key = apiKey();
  if (!key) throw new UsersError("API key Drivebase belum diisi (DRIVEBASE_API_KEY)", 503);
  const qs = opts.query ? `?${new URLSearchParams(opts.query).toString()}` : "";
  let res: Response;
  try {
    res = await fetch(`${apiBase()}${path}${qs}`, {
      method,
      headers: {
        authorization: `Bearer ${key}`,
        ...(opts.body !== undefined ? { "content-type": "application/json" } : {}),
      },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      cache: "no-store",
    });
  } catch {
    throw new UsersError(
      "Tidak bisa menghubungi Drivebase — periksa DRIVEBASE_URL dan status deployment-nya",
      502,
    );
  }
  const json = (await res.json().catch(() => null)) as Envelope<T> | null;
  if (!res.ok || !json?.success) {
    const code = json?.error?.code ?? "unknown";
    let message = json?.error?.message ?? `Drivebase menolak permintaan (HTTP ${res.status})`;
    if (res.status === 401 || res.status === 403) {
      message = `API key Drivebase ditolak (${message}) — pastikan memakai key db_live_... dari project yang benar`;
      throw new DrivebaseHttpError(message, 502, code);
    }
    throw new DrivebaseHttpError(message, res.status >= 500 ? 502 : res.status, code);
  }
  return json;
}

// ---------------------------------------------------------------------------
// Tabel sd_users (dibuat otomatis)
// ---------------------------------------------------------------------------

interface UserRow {
  id: string;
  username: string;
  username_lower: string;
  password_hash: string;
  role: string;
  last_login: string | null;
  created_at: string;
}

let migration: Promise<void> | null = null;

async function ensureTable(): Promise<void> {
  const name = dbName();
  const dbs = await call<Array<{ name: string }>>("GET", "/databases");
  if (!(dbs.data ?? []).some((d) => d.name === name)) {
    await call("POST", "/databases", {
      body: { name, description: "Akun login SalesDeck" },
    });
  }

  let exists = true;
  try {
    await call("GET", `/tables/${TABLE}`);
  } catch (error) {
    if (error instanceof DrivebaseHttpError && (error.status === 404 || error.code === "not_found")) {
      exists = false;
    } else {
      throw error;
    }
  }
  if (!exists) {
    await call("POST", "/tables", {
      body: {
        database: name,
        name: TABLE,
        columns: [
          { name: "username", type: "text", required: true },
          { name: "username_lower", type: "text", required: true },
          { name: "password_hash", type: "text", required: true },
          { name: "role", type: "text", required: true },
          { name: "last_login", type: "text", required: false },
        ],
      },
    });
  }

  // Seed admin pertama dari env bila tabel masih kosong.
  const first = await call<UserRow[]>("GET", `/data/${TABLE}`, { query: { limit: "1" } });
  if ((first.meta?.total_matched ?? first.data?.length ?? 0) === 0) {
    const username = dashboardUsername();
    await call("POST", `/data/${TABLE}`, {
      body: {
        username,
        username_lower: username.toLowerCase(),
        password_hash: hashPassword(dashboardPassword()),
        role: "admin",
      },
    });
  }
}

function ensure(): Promise<void> {
  if (!migration) {
    migration = ensureTable().catch((error) => {
      migration = null; // coba lagi di request berikutnya
      throw error;
    });
  }
  return migration;
}

async function findByUsername(username: string): Promise<UserRow | null> {
  const res = await call<UserRow[]>("GET", `/data/${TABLE}`, {
    query: { "filter[username_lower]": username.trim().toLowerCase(), limit: "1" },
  });
  return res.data?.[0] ?? null;
}

function toRole(r: string): Role {
  return r === "admin" ? "admin" : "staff";
}

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------

/** Constant-time string compare that tolerates length mismatch. */
function envSafeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}

/** Env-account fallback. */
function envVerify(username: string, password: string): boolean {
  const okUser = envSafeEqual(username.trim().toLowerCase(), dashboardUsername().toLowerCase());
  const okPass = envSafeEqual(password, dashboardPassword());
  return okUser && okPass;
}

export async function authenticate(username: string, password: string): Promise<SessionUser | null> {
  const uname = username.trim();
  if (!uname || !password) return null;

  if (usersMode() === "env") {
    return envVerify(uname, password) ? { username: dashboardUsername(), role: "admin" } : null;
  }

  try {
    await ensure();
    const user = await findByUsername(uname);
    if (!user) return null;
    if (!verifyPassword(password, user.password_hash)) return null;

    call("PATCH", `/data/${TABLE}/${user.id}`, {
      body: { last_login: new Date().toISOString() },
    }).catch(() => undefined);

    return { username: user.username, role: toRole(user.role) };
  } catch {
    // Drivebase tak terjangkau — akun env tetap bisa masuk supaya pemilik
    // tidak terkunci keluar.
    return envVerify(uname, password) ? { username: dashboardUsername(), role: "admin" } : null;
  }
}

// ---------------------------------------------------------------------------
// Management (admin only)
// ---------------------------------------------------------------------------

function toRecord(r: UserRow): UserRecord {
  return {
    id: r.id,
    username: r.username,
    role: toRole(r.role),
    createdAt: new Date(r.created_at).toISOString(),
    lastLogin: r.last_login ? new Date(r.last_login).toISOString() : null,
  };
}

export async function listUsers(): Promise<UserRecord[]> {
  await ensure();
  const all: UserRow[] = [];
  for (let offset = 0; offset < 5000; offset += 100) {
    const res = await call<UserRow[]>("GET", `/data/${TABLE}`, {
      query: { limit: "100", offset: String(offset), sort: "__created_at" },
    });
    all.push(...(res.data ?? []));
    if (!res.meta?.has_more) break;
  }
  return all.map(toRecord);
}

export const USERNAME_PATTERN = /^[A-Za-z0-9._-]{3,32}$/;

export async function createUser(
  username: string,
  password: string,
  role: Role,
): Promise<UserRecord> {
  if (!USERNAME_PATTERN.test(username)) {
    throw new UsersError(
      "Username 3–32 karakter, hanya huruf, angka, titik, underscore, strip",
      400,
    );
  }
  if (password.length < 8) {
    throw new UsersError("Password minimal 8 karakter", 400);
  }
  await ensure();
  if (await findByUsername(username)) {
    throw new UsersError("Username sudah dipakai", 409);
  }
  const res = await call<UserRow>("POST", `/data/${TABLE}`, {
    body: {
      username,
      username_lower: username.toLowerCase(),
      password_hash: hashPassword(password),
      role,
    },
  });
  if (!res.data) throw new UsersError("Gagal menyimpan akun baru", 500);
  return toRecord(res.data);
}

export async function deleteUser(id: string, actingUsername: string): Promise<void> {
  await ensure();
  let target: UserRow | null = null;
  try {
    const res = await call<UserRow>("GET", `/data/${TABLE}/${encodeURIComponent(id)}`);
    target = res.data ?? null;
  } catch (error) {
    if (!(error instanceof DrivebaseHttpError && error.status === 404)) throw error;
  }
  if (!target) throw new UsersError("Akun tidak ditemukan", 404);
  if (target.username.toLowerCase() === actingUsername.toLowerCase()) {
    throw new UsersError("Tidak bisa menghapus akun sendiri", 400);
  }
  if (target.role === "admin") {
    const admins = await call<UserRow[]>("GET", `/data/${TABLE}`, {
      query: { "filter[role]": "admin", limit: "1" },
    });
    if ((admins.meta?.total_matched ?? 0) <= 1) {
      throw new UsersError("Minimal harus ada satu admin tersisa", 400);
    }
  }
  await call("DELETE", `/data/${TABLE}/${encodeURIComponent(id)}`);
}

// ---------------------------------------------------------------------------
// Self-service
// ---------------------------------------------------------------------------

export async function changeOwnPassword(
  username: string,
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  if (newPassword.length < 8) {
    throw new UsersError("Password baru minimal 8 karakter", 400);
  }
  const auth = await authenticate(username, currentPassword);
  if (!auth) throw new UsersError("Password saat ini salah", 401);
  const user = await findByUsername(username);
  if (!user) throw new UsersError("Akun tidak ditemukan di database", 404);
  await call("PATCH", `/data/${TABLE}/${user.id}`, {
    body: { password_hash: hashPassword(newPassword) },
  });
}
