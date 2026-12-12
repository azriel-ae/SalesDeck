import { NextResponse } from "next/server";
import { requireUser, errorResponse } from "@/lib/api-guard";
import { changeOwnPassword, usersMode } from "@/lib/users";

export const runtime = "nodejs";

/** PATCH { currentPassword, newPassword } → change the signed-in password. */
export async function PATCH(request: Request) {
  const guard = await requireUser();
  if (guard instanceof NextResponse) return guard;
  if (usersMode() !== "db") {
    return NextResponse.json(
      {
        error:
          "Password akun tunggal diatur lewat env var SALESDECK_PASSWORD di Vercel — aktifkan DATABASE_URL untuk bisa ganti password di sini.",
      },
      { status: 400 },
    );
  }
  const body = (await request.json().catch(() => null)) as
    | { currentPassword?: unknown; newPassword?: unknown }
    | null;
  const currentPassword =
    typeof body?.currentPassword === "string" ? body.currentPassword : "";
  const newPassword = typeof body?.newPassword === "string" ? body.newPassword : "";

  if (!currentPassword || !newPassword) {
    return NextResponse.json(
      { error: "Password saat ini dan password baru wajib diisi" },
      { status: 400 },
    );
  }
  try {
    await changeOwnPassword(guard.username, currentPassword, newPassword);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error, "Gagal mengganti password");
  }
}
