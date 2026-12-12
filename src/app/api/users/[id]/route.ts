import { NextResponse } from "next/server";
import { requireAdmin, errorResponse } from "@/lib/api-guard";
import { deleteUser, usersMode } from "@/lib/users";

export const runtime = "nodejs";

/** DELETE → remove an account (admin only, cannot delete self/last admin). */
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;
  if (usersMode() !== "db") {
    return NextResponse.json({ error: "Mode database tidak aktif" }, { status: 400 });
  }
  const { id } = await params;
  if (!id) {
    return NextResponse.json({ error: "ID akun tidak valid" }, { status: 400 });
  }
  try {
    await deleteUser(id, guard.username);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error, "Gagal menghapus akun");
  }
}
