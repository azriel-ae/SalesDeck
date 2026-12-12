import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE = "sd_session";

/** Security headers on every response — cheap, zero-cost hardening. */
const SECURITY_HEADERS: Record<string, string> = {
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=()",
};

function harden(res: NextResponse): NextResponse {
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.headers.set(k, v);
  return res;
}

/**
 * Route protection. Presence-only here (edge runtime — no node:crypto);
 * every API route re-verifies the HMAC signature server-side before it
 * touches Drivebase.
 */
export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasSession = Boolean(request.cookies.get(SESSION_COOKIE)?.value);

  if (pathname === "/login") {
    if (hasSession) {
      return harden(NextResponse.redirect(new URL("/", request.url)));
    }
    return harden(NextResponse.next());
  }

  if (pathname.startsWith("/api/auth")) return harden(NextResponse.next());

  if (pathname.startsWith("/api/")) {
    if (!hasSession) {
      return harden(
        NextResponse.json({ error: "Silakan masuk dulu" }, { status: 401 }),
      );
    }
    return harden(NextResponse.next());
  }

  if (!hasSession) {
    return harden(NextResponse.redirect(new URL("/login", request.url)));
  }
  return harden(NextResponse.next());
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|.*\\..*).*)"],
};
