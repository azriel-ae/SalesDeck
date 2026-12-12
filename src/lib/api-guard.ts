import "server-only";
import { NextResponse } from "next/server";
import { getSessionUser, type SessionUser } from "./session";

/** 401 wrapper for API routes. */
export async function requireUser(): Promise<SessionUser | NextResponse> {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Silakan masuk dulu" }, { status: 401 });
  }
  return user;
}

/** 403 wrapper — admin-only actions (user & data management). */
export async function requireAdmin(): Promise<SessionUser | NextResponse> {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Silakan masuk dulu" }, { status: 401 });
  }
  if (user.role !== "admin") {
    return NextResponse.json(
      { error: "Aksi ini hanya untuk admin" },
      { status: 403 },
    );
  }
  return user;
}

/** Maps a thrown error to a JSON response with the right status. */
export function errorResponse(error: unknown, fallback: string, status = 500): NextResponse {
  const statusFromError =
    typeof error === "object" && error !== null && "status" in error && typeof (error as { status: unknown }).status === "number"
      ? (error as { status: number }).status
      : status;
  let message = error instanceof Error ? error.message : fallback;
  // DATABASE_URL tidak bisa dihubungi → beri petunjuk yang bisa langsung
  // ditindaklanjuti, bukan cuma pesan teknis pg ("getaddrinfo ENOTFOUND …").
  if (/ENOTFOUND|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|password authentication/i.test(message)) {
    message +=
      " — DATABASE_URL tidak valid/bisa dihubungi. Salin ulang connection string lengkap dari Drivebase, tempel di Vercel (Settings → Environment Variables → DATABASE_URL), lalu Redeploy.";
  }
  return NextResponse.json({ error: message }, { status: statusFromError });
}
