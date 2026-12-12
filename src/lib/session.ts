import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

/**
 * SalesDeck's own login. The session is a short HMAC-signed cookie —
 * nothing about the user is persisted in the cookie itself.
 *
 * Accounts come from two places (see lib/users.ts):
 * - DATABASE_URL set  → users live in the `sd_users` table (roles included)
 * - DATABASE_URL unset → single env account (SALESDECK_USERNAME/PASSWORD)
 */

export const SESSION_COOKIE = "sd_session";

export type Role = "admin" | "staff";

export interface SessionUser {
  username: string;
  role: Role;
}

const DEFAULT_USERNAME = "admin";
const DEFAULT_PASSWORD = "salesdeck123";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function dashboardUsername(): string {
  return process.env.SALESDECK_USERNAME ?? DEFAULT_USERNAME;
}

export function dashboardPassword(): string {
  return process.env.SALESDECK_PASSWORD ?? DEFAULT_PASSWORD;
}

function sessionSecret(): string {
  const explicit = process.env.SALESDECK_SECRET;
  if (explicit) return explicit;
  // Fallback unik per deployment: diturunkan dari DATABASE_URL, jadi token
  // tidak bisa dipalsukan dengan default publik saat SALESDECK_SECRET lupa
  // diisi. (Ganti DATABASE_URL = semua sesi otomatis logout — aman.)
  const dbUrl = process.env.DATABASE_URL;
  if (dbUrl) {
    return createHash("sha256").update(`salesdeck:${dbUrl}`).digest("hex");
  }
  return "salesdeck-session-v1"; // hanya untuk dev lokal tanpa database
}

function hmac(payload: string): string {
  return createHmac("sha256", sessionSecret()).update(payload).digest("hex").slice(0, 32);
}

function equalConstTime(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return a.length === b.length && timingSafeEqual(bufA, bufB);
}

/** "<payload>.<hmac>" where payload is username|role|expiry, base64url-wrapped. */
export function createSessionToken(user: SessionUser): string {
  const expires = Date.now() + SESSION_TTL_MS;
  const payload = `${user.username}|${user.role}|${expires}`;
  const encoded = Buffer.from(payload).toString("base64url");
  return `${encoded}.${hmac(payload)}`;
}

/** Returns the signed-in user, or null when absent/tampered/expired. */
export function verifySessionToken(token: string | undefined | null): SessionUser | null {
  if (!token) return null;
  const dot = token.lastIndexOf(".");
  if (dot <= 0) return null;
  const encoded = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  let payload: string;
  try {
    payload = Buffer.from(encoded, "base64url").toString();
  } catch {
    return null;
  }
  if (!equalConstTime(sig, hmac(payload))) return null;
  const parts = payload.split("|");
  if (parts.length !== 3) return null;
  const [username, role, expiresRaw] = parts;
  const expires = Number(expiresRaw);
  const safeRole: Role = role === "admin" ? "admin" : "staff";
  if (!username || !Number.isFinite(expires) || Date.now() > expires) return null;
  return { username, role: safeRole };
}

/** Reads the session from the request cookies (server components/routes). */
export async function getSessionUser(): Promise<SessionUser | null> {
  const store = await cookies();
  return verifySessionToken(store.get(SESSION_COOKIE)?.value);
}
