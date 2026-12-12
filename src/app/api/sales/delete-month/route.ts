import { NextResponse } from "next/server";
import { requireAdmin, errorResponse } from "@/lib/api-guard";
import { DrivebaseError, drivebase } from "@/lib/drivebase";
import { analyzeRows, monthOfRow } from "@/lib/format";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * POST { project, month } → soft-deletes every row of that project that
 * falls in the month (payload date column, received-at as fallback).
 * Same rules as the other deletes: SalesDeck's copy only, re-send from
 * Drivebase restores everything.
 */
export async function POST(request: Request) {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;

  const body = (await request.json().catch(() => null)) as
    | { project?: unknown; month?: unknown }
    | null;
  const project = typeof body?.project === "string" ? body.project.trim() : "";
  const month = typeof body?.month === "string" ? body.month.trim() : "";

  if (!project || !/^\d{4}-\d{2}$/.test(month)) {
    return NextResponse.json(
      { error: "Sertakan project dan month (format YYYY-MM)" },
      { status: 400 },
    );
  }

  try {
    const { rows } = await drivebase.listData(project);
    const info = analyzeRows(rows.map((r) => r.payload));
    const targets = rows.filter((row) => monthOfRow(row, info.dateKey) === month);
    if (targets.length === 0) {
      return NextResponse.json({ deleted: 0, month });
    }
    // Small parallel batches — polite to Drivebase, fast for big months.
    const BATCH = 8;
    for (let i = 0; i < targets.length; i += BATCH) {
      await Promise.all(
        targets.slice(i, i + BATCH).map((row) =>
          drivebase.deleteRow(row.id).catch(() => null),
        ),
      );
    }
    return NextResponse.json({
      deleted: targets.length,
      month,
      project,
    });
  } catch (error) {
    if (error instanceof DrivebaseError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return errorResponse(error, "Gagal menghapus data bulanan");
  }
}
