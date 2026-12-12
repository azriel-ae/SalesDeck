import "server-only";
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { Pool } from "pg";
import type { Role, SessionUser } from "./session";
import { dashboardPassword, dashboardUsername } from "./session";

/**
 * Accounts. SalesDeck's own user table — completely separate from the
 * sales data, which still only ever flows in from Drivebase over HTTP.
 *
 * - DATABASE_URL set   → users live in the `sd_users` table (a Postgres
 *   project created from Drivebase works fine).
 * - DATABASE_URL unset → single env account (SALESDECK_USERNAME/PASSWORD)
 *   and account management is disabled in the UI.
 */

export interface UserRecord {
  id: string;
  username: string;
  role: Role;
  createdAt: string;
  lastLogin: string | null;
}

export type UsersMode = "db" | "env";

export function usersMode(): UsersMode {
  return process.env.DATABASE_URL ? "db" : "env";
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
// Pool
// ---------------------------------------------------------------------------

let pool: Pool | null = null;
let migration: Promise<void> | null = null;

function db(): Pool {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL belum diisi");
  if (!pool) {
    let ssl: { rejectUnauthorized: false } | undefined;
    try {
      const hostname = new URL(url).hostname;
      const needsSsl =
        /sslmode=require/i.test(url) ||
        /neon\.tech$/i.test(hostname) ||
        /supabase\.(co|com)$/i.test(hostname) ||
        /render\.com$/i.test(hostname);
      if (needsSsl) ssl = { rejectUnauthorized: false };
    } catch {
      // leave ssl undefined — let pg decide
    }
    pool = new Pool({
      connectionString: url,
      ssl,
      max: 5,
      idleTimeoutMillis: 20_000,
      connectionTimeoutMillis: 10_000,
    });
  }
  return pool;
}

/** Creates the table (idempotent) and seeds the default admin once. */
async function ensureUsersTable(): Promise<void> {
  await db().query(`
    CREATE TABLE IF NOT EXISTS sd_users (
      id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      username      text NOT NULL UNIQUE,
      password_hash text NOT NULL,
      role          text NOT NULL DEFAULT 'staff',
      created_at    timestamptz NOT NULL DEFAULT now(),
      last_login    timestamptz
    )
  `);
  const { rows } = await db().query<{ count: string }>(
    "SELECT count(*)::text AS count FROM sd_users",
  );
  if (Number(rows[0]?.count ?? "0") === 0) {
    const username = dashboardUsername();
    await db().query(
      `INSERT INTO sd_users (username, password_hash, role)
       VALUES ($1, $2, 'admin')
       ON CONFLICT (username) DO NOTHING`,
      [username, hashPassword(dashboardPassword())],
    );
  }
}

function ensure(): Promise<void> {
  if (!migration) {
    migration = ensureUsersTable().catch((error) => {
      migration = null; // retry on next cold start
      throw error;
    });
  }
  return migration;
}

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------

/** Constant-time string compare that tolerates length mismatch —
 *  timingSafeEqual throws on different lengths, which would turn every
 *  wrong-length password into a 500 instead of a clean 401. */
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
    const { rows } = await db().query<{ username: string; role: string; password_hash: string }>(
      "SELECT username, role, password_hash FROM sd_users WHERE lower(username) = lower($1) LIMIT 1",
      [uname],
    );
    const user = rows[0];
    if (!user) return null;
    if (!verifyPassword(password, user.password_hash)) return null;

    db()
      .query("UPDATE sd_users SET last_login = now() WHERE lower(username) = lower($1)", [uname])
      .catch(() => undefined);

    return {
      username: user.username,
      role: user.role === "admin" ? "admin" : "staff",
    };
  } catch {
    // Database unreachable — fall back to the env account so the owner can
    // still sign in instead of being locked out by a bad DATABASE_URL.
    return envVerify(uname, password) ? { username: dashboardUsername(), role: "admin" } : null;
  }
}

// ---------------------------------------------------------------------------
// Management (admin only)
// ---------------------------------------------------------------------------

export async function listUsers(): Promise<UserRecord[]> {
  await ensure();
  const { rows } = await db().query<{
    id: string;
    username: string;
    role: string;
    created_at: Date;
    last_login: Date | null;
  }>("SELECT id, username, role, created_at, last_login FROM sd_users ORDER BY created_at ASC");
  return rows.map((r) => ({
    id: r.id,
    username: r.username,
    role: r.role === "admin" ? "admin" : "staff",
    createdAt: new Date(r.created_at).toISOString(),
    lastLogin: r.last_login ? new Date(r.last_login).toISOString() : null,
  }));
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
  try {
    const { rows } = await db().query<{
      id: string;
      username: string;
      role: string;
      created_at: Date;
      last_login: null;
    }>(
      `INSERT INTO sd_users (username, password_hash, role)
       VALUES ($1, $2, $3)
       RETURNING id, username, role, created_at, last_login`,
      [username, hashPassword(password), role],
    );
    const r = rows[0];
    return {
      id: r.id,
      username: r.username,
      role: r.role === "admin" ? "admin" : "staff",
      createdAt: new Date(r.created_at).toISOString(),
      lastLogin: null,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (/duplicate key|unique/i.test(message)) {
      throw new UsersError("Username sudah dipakai", 409);
    }
    throw new UsersError("Gagal menyimpan akun baru", 500);
  }
}

export async function deleteUser(id: string, actingUsername: string): Promise<void> {
  await ensure();
  const { rows } = await db().query<{ username: string; role: string }>(
    "SELECT username, role FROM sd_users WHERE id = $1",
    [id],
  );
  const target = rows[0];
  if (!target) throw new UsersError("Akun tidak ditemukan", 404);
  if (target.username.toLowerCase() === actingUsername.toLowerCase()) {
    throw new UsersError("Tidak bisa menghapus akun sendiri", 400);
  }
  if (target.role === "admin") {
    const { rows: admins } = await db().query<{ count: string }>(
      "SELECT count(*)::text AS count FROM sd_users WHERE role = 'admin'",
    );
    if (Number(admins[0]?.count ?? "0") <= 1) {
      throw new UsersError("Minimal harus ada satu admin tersisa", 400);
    }
  }
  await db().query("DELETE FROM sd_users WHERE id = $1", [id]);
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
  await db().query(
    "UPDATE sd_users SET password_hash = $1 WHERE lower(username) = lower($2)",
    [hashPassword(newPassword), username],
  );
}

export class UsersError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}
