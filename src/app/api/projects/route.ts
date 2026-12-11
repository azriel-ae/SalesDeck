import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { DrivebaseError, drivebase } from "@/lib/drivebase";

export const runtime = "nodejs";

const ID_PROJECT_PATTERN = /^[A-Za-z0-9._-]{1,64}$/;

/** GET → project list with live row counts (proxy to Drivebase). */
export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Silakan masuk dulu" }, { status: 401 });
  }
  try {
    const { projects } = await drivebase.listProjects();
    return NextResponse.json({ projects });
  } catch (error) {
    const status = error instanceof DrivebaseError ? error.status : 500;
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Gagal memuat project" },
      { status },
    );
  }
}

/**
 * POST { idProject, name } → registers a project with a hand-typed
 * id_project. The id must match the literal the command's SQL uses
 * ('coratcoret' AS id_project) — that shared key keeps data per project.
 */
export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Silakan masuk dulu" }, { status: 401 });
  }
  const body = (await request.json().catch(() => null)) as
    | { idProject?: unknown; name?: unknown }
    | null;
  const idProject = typeof body?.idProject === "string" ? body.idProject.trim() : "";
  const name = typeof body?.name === "string" ? body.name.trim() : "";

  if (!idProject) {
    return NextResponse.json({ error: "id_project wajib diisi" }, { status: 400 });
  }
  if (!ID_PROJECT_PATTERN.test(idProject)) {
    return NextResponse.json(
      {
        error:
          "id_project hanya boleh huruf, angka, titik, underscore, dan strip (maks 64)",
      },
      { status: 400 },
    );
  }

  try {
    const { project } = await drivebase.addProject(idProject, name || undefined);
    return NextResponse.json({ project }, { status: 201 });
  } catch (error) {
    const status = error instanceof DrivebaseError ? error.status : 500;
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Gagal menambah project" },
      { status },
    );
  }
}
