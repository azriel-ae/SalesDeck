import { NextResponse } from "next/server";
import { requireAdmin, errorResponse } from "@/lib/api-guard";
import { createUser, listUsers, usersMode } from "@/lib/users";
import type { Role } from "@/lib/session";

export const runtime = "nodejs";

/** GET → all accounts (admin only). */
export async function GET() {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;
  if (usersMode() !== "db") {
    return NextResponse.json(
      {
        error:
          "Manajemen akun butuh DATABASE_URL — isi env var itu dulu di Vercel (lihat halaman Kelola Akun)",
      },
      { status: 400 },
    );
  }
  try {
    return NextResponse.json({ users: await listUsers(), mode: "db" });
  } catch (error) {
    return errorResponse(error, "Gagal memuat akun");
  }
}

/** POST { username, password, role } → new account (admin only). */
export async function POST(request: Request) {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;
  if (usersMode() !== "db") {
    return NextResponse.json(
      {
        error:
          "Manajemen akun butuh DATABASE_URL — isi env var itu dulu di Vercel (lihat halaman Kelola Akun)",
      },
      { status: 400 },
    );
  }

  const body = (await request.json().catch(() => null)) as
    | { username?: unknown; password?: unknown; role?: unknown }
    | null;
  const username = typeof body?.username === "string" ? body.username.trim() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  const role: Role = body?.role === "admin" ? "admin" : "staff";

  try {
    const user = await createUser(username, password, role);
    return NextResponse.json({ user }, { status: 201 });
  } catch (error) {
    return errorResponse(error, "Gagal menambah akun");
  }
}
