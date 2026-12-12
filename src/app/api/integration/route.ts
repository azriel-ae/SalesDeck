import { NextResponse } from "next/server";
import { requireUser } from "@/lib/api-guard";
import { drivebase, drivebaseUrl } from "@/lib/drivebase";
import { usersMode } from "@/lib/users";

export const runtime = "nodejs";

/** GET → integration & account-mode status for the Pengaturan page. */
export async function GET() {
  const guard = await requireUser();
  if (guard instanceof NextResponse) return guard;

  const base = drivebaseUrl();
  if (!base) {
    return NextResponse.json({
      drivebaseUrl: "",
      configured: false,
      reachable: false,
      error: "DRIVEBASE_URL belum diisi",
      usersMode: usersMode(),
    });
  }

  const started = Date.now();
  try {
    const { projects } = await drivebase.listProjects();
    return NextResponse.json({
      drivebaseUrl: base,
      configured: true,
      reachable: true,
      latencyMs: Date.now() - started,
      projectCount: projects.length,
      usersMode: usersMode(),
    });
  } catch (error) {
    return NextResponse.json({
      drivebaseUrl: base,
      configured: true,
      reachable: false,
      error: error instanceof Error ? error.message : "Drivebase tidak merespons",
      usersMode: usersMode(),
    });
  }
}
