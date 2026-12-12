import "server-only";

/**
 * Login throttling — in-memory, per origin IP.
 *
 * 8 kegagalan dalam 10 menit → kunci 15 menit. Cukup untuk mematikan
 * brute-force dari satu sumber, ringan, dan tanpa tabel tambahan.
 * (Multi-instance deployment tetap aman: tiap instance membatasi sendiri.)
 */

interface Bucket {
  fails: number[];
  lockedUntil: number;
}

const WINDOW_MS = 10 * 60_000;
const MAX_FAILS = 8;
const LOCK_MS = 15 * 60_000;

const buckets = new Map<string, Bucket>();

/** Stable key per origin — Vercel/edge front the app, so x-forwarded-for is set. */
export function loginKey(request: Request): string {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    "local";
  return ip.toLowerCase();
}

/** Milliseconds of lockout left, 0 when not locked. */
export function lockRemaining(key: string): number {
  const b = buckets.get(key);
  if (!b) return 0;
  return Math.max(0, b.lockedUntil - Date.now());
}

export function recordLoginFailure(key: string): void {
  const now = Date.now();
  const b = buckets.get(key) ?? { fails: [], lockedUntil: 0 };
  b.fails = b.fails.filter((t) => now - t < WINDOW_MS);
  b.fails.push(now);
  if (b.fails.length >= MAX_FAILS) {
    b.lockedUntil = now + LOCK_MS;
    b.fails = [];
  }
  buckets.set(key, b);
}

export function recordLoginSuccess(key: string): void {
  buckets.delete(key);
}
