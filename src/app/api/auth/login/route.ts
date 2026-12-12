import { NextResponse } from "next/server";
import { SESSION_COOKIE, createSessionToken } from "@/lib/session";
import { authenticate } from "@/lib/users";

export const runtime = "nodejs";

/** POST { username, password } → signed session cookie (DB or env account). */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as
    | { username?: unknown; password?: unknown }
    | null;
  const username = typeof body?.username === "string" ? body.username.trim() : "";
  const password = typeof body?.password === "string" ? body.password : "";

  if (!username || !password) {
    return NextResponse.json(
      { error: "Username dan password wajib diisi" },
      { status: 400 },
    );
  }

  let user: Awaited<ReturnType<typeof authenticate>> = null;
  try {
    user = await authenticate(username, password);
  } catch {
    return NextResponse.json(
      { error: "Tidak bisa memeriksa akun — periksa DATABASE_URL kalau mode database aktif" },
      { status: 500 },
    );
  }
  if (!user) {
    return NextResponse.json(
      { error: "Username atau password salah" },
      { status: 401 },
    );
  }

  const res = NextResponse.json({ ok: true, role: user.role });
  res.cookies.set(SESSION_COOKIE, createSessionToken(user), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  });
  return res;
}
