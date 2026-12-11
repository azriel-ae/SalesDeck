import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

/**
 * SalesDeck's own login. The dashboard has no database of its own —
 * credentials come from env vars and the session is a short HMAC-signed
 * cookie, so nothing is persisted anywhere.
 *
 * - SALESDECK_USERNAME / SALESDECK_PASSWORD override the defaults; the
 *   defaults keep a fresh deployment usable out of the box.
 * - The cookie is httpOnly + SameSite=Lax and signed with
 *   SALESDECK_SECRET; the password itself never reaches the client.
 */

export const SESSION_COOKIE = "sd_session";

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
  return process.env.SALESDECK_SECRET ?? "salesdeck-session-v1";
}

function hmac(payload: string): string {
  return createHmac("sha256", sessionSecret()).update(payload).digest("hex").slice(0, 32);
}

function equalConstTime(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return a.length === b.length && timingSafeEqual(bufA, bufB);
}

/** Constant-time credential check. */
export function verifyCredentials(username: string, password: string): boolean {
  const okUser = equalConstTime(username.trim().toLowerCase(), dashboardUsername().toLowerCase());
  const okPass = equalConstTime(password, dashboardPassword());
  return okUser && okPass;
}

/** "<payload>.<hmac>" where payload is username|expiry, base64url-wrapped. */
export function createSessionToken(username: string): string {
  const expires = Date.now() + SESSION_TTL_MS;
  const payload = `${username}|${expires}`;
  const encoded = Buffer.from(payload).toString("base64url");
  return `${encoded}.${hmac(payload)}`;
}

/** Returns the signed-in username, or null when absent/tampered/expired. */
export function verifySessionToken(token: string | undefined | null): string | null {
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
  const sep = payload.lastIndexOf("|");
  if (sep <= 0) return null;
  const username = payload.slice(0, sep);
  const expires = Number(payload.slice(sep + 1));
  if (!username || !Number.isFinite(expires) || Date.now() > expires) return null;
  return username;
}

/** Reads the session from the request cookies (server components/routes). */
export async function getSessionUser(): Promise<string | null> {
  const store = await cookies();
  return verifySessionToken(store.get(SESSION_COOKIE)?.value);
}
