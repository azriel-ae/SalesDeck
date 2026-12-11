import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { DrivebaseError, drivebase } from "@/lib/drivebase";

export const runtime = "nodejs";

async function requireUser(): Promise<NextResponse | null> {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Silakan masuk dulu" }, { status: 401 });
  }
  return null;
}

/**
 * GET ?project=coratcoret → the project's active rows, straight from
 * Drivebase. SalesDeck never stores them locally.
 */
export async function GET(request: Request) {
  const denied = await requireUser();
  if (denied) return denied;

  const project = new URL(request.url).searchParams.get("project") ?? "";
  if (!project.trim()) {
    return NextResponse.json({ error: "Pilih project dulu" }, { status: 400 });
  }
  try {
    const data = await drivebase.listData(project);
    return NextResponse.json(data);
  } catch (error) {
    const status = error instanceof DrivebaseError ? error.status : 500;
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Gagal memuat data" },
      { status },
    );
  }
}

/**
 * DELETE ?id=<row-id> or ?project=<id_project> → soft delete on the
 * Drivebase side, scoped to the sales dashboard's copy only. Nothing in
 * Drivebase's own tables changes, and a re-send restores the rows.
 */
export async function DELETE(request: Request) {
  const denied = await requireUser();
  if (denied) return denied;

  const params = new URL(request.url).searchParams;
  const id = params.get("id");
  const project = params.get("project");

  try {
    if (id) {
      const result = await drivebase.deleteRow(id);
      return NextResponse.json(result);
    }
    if (project && project.trim()) {
      const result = await drivebase.deleteProjectData(project);
      return NextResponse.json(result);
    }
    return NextResponse.json(
      { error: "Sertakan id atau project yang mau dihapus" },
      { status: 400 },
    );
  } catch (error) {
    const status = error instanceof DrivebaseError ? error.status : 500;
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Gagal menghapus data" },
      { status },
    );
  }
}
