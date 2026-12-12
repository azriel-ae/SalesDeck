"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Banner, EmptyState, LoadingGhost, useToast } from "./ui";
import { IconChart, IconDownload, IconRefresh, IconTrophy } from "./icons";
import {
  analyzeRows,
  formatCompact,
  formatNumber,
  formatRupiah,
  monthLabel,
  monthOf,
  monthOfRow,
  monthsOfRows,
  prevMonthKey,
  sumOf,
} from "@/lib/format";
import type { SalesProject, SalesRow } from "@/lib/types";

/* ------------------------------------------------------------------ */
/* Bar chart per bulan                                                 */
/* ------------------------------------------------------------------ */

function MonthChart({
  points,
  currency,
}: {
  points: { label: string; value: number }[];
  currency: boolean;
}) {
  const [hover, setHover] = useState<number | null>(null);
  if (points.length === 0) return null;

  const W = 640;
  const H = 240;
  const PAD = { t: 18, r: 12, b: 30, l: 56 };
  const plotW = W - PAD.l - PAD.r;
  const plotH = H - PAD.t - PAD.b;

  const max = Math.max(...points.map((p) => p.value), 1);
  const span = max;
  const n = points.length;
  const slot = plotW / n;
  const barW = Math.min(40, slot * 0.6);
  const x = (i: number) => PAD.l + slot * i + slot / 2;
  const y = (v: number) => PAD.t + (1 - v / span) * plotH;

  const fmt = (v: number) => (currency ? `Rp ${formatCompact(v)}` : formatCompact(v));
  const fmtFull = (v: number) => (currency ? formatRupiah(v) : formatNumber(v));
  const levels = [0, 1 / 3, 2 / 3, 1].map((f) => f * span);

  const shortMonth = (m: string) => {
    const mm = /^(\d{4})-(\d{2})$/.exec(m);
    if (!mm) return m;
    const d = new Date(Number(mm[1]), Number(mm[2]) - 1, 1, 12);
    return new Intl.DateTimeFormat("id-ID", { month: "short", year: "2-digit" }).format(d);
  };

  return (
    <div className="chart-box">
      <svg
        className="trend"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Grafik total per bulan"
        onMouseLeave={() => setHover(null)}
      >
        {levels.map((v, i) => (
          <g key={i}>
            <line className="trend-grid" x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} />
            <text className="trend-axis" x={PAD.l - 8} y={y(v) + 3.5} textAnchor="end">
              {fmt(v)}
            </text>
          </g>
        ))}
        {points.map((p, i) => (
          <g key={p.label}>
            <rect
              className="trend-bar"
              x={x(i) - barW / 2}
              y={y(p.value)}
              width={barW}
              height={Math.max(2, PAD.t + plotH - y(p.value))}
              rx={Math.min(5, barW / 2)}
              opacity={hover === null || hover === i ? 1 : 0.35}
              onMouseEnter={() => setHover(i)}
            />
            <text
              className="trend-axis"
              x={x(i)}
              y={H - 9}
              textAnchor="middle"
            >
              {shortMonth(p.label)}
            </text>
          </g>
        ))}
      </svg>
      {hover !== null && (
        <div
          className="chart-tip"
          style={{ left: `${(x(hover) / W) * 100}%`, top: `${(y(points[hover].value) / H) * 100}%` }}
        >
          <b>{monthLabel(points[hover].label)}</b>
          <span className="v">{fmtFull(points[hover].value)}</span>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* View                                                                */
/* ------------------------------------------------------------------ */

interface MonthAgg {
  month: string;
  total: number;
  count: number;
  delta: number | null; // vs bulan sebelumnya
}

export default function LaporanView({
  role,
  initialProject,
}: {
  role: "admin" | "staff";
  initialProject: string;
}) {
  const { toast, show, node } = useToast();

  const [projects, setProjects] = useState<SalesProject[]>([]);
  const [selected, setSelected] = useState(initialProject);
  const [projectsLoaded, setProjectsLoaded] = useState(false);
  const [loadingProjects, setLoadingProjects] = useState(false);

  const [rows, setRows] = useState<SalesRow[] | null>(null);
  const [activeProject, setActiveProject] = useState<string | null>(null);
  const [loadingRows, setLoadingRows] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  const loadingRef = useRef(false);

  const loadProjects = useCallback(async () => {
    setLoadingProjects(true);
    try {
      const res = await fetch("/api/projects");
      const body = (await res.json().catch(() => null)) as
        | { projects?: SalesProject[]; error?: string }
        | null;
      if (!res.ok) {
        setBanner(body?.error ?? "Gagal memuat project");
        return;
      }
      setProjects(body?.projects ?? []);
      setBanner(null);
    } catch {
      setBanner("Koneksi bermasalah — coba lagi");
    } finally {
      setLoadingProjects(false);
      setProjectsLoaded(true);
    }
  }, []);

  const loadRows = useCallback(async (project: string) => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    setLoadingRows(true);
    try {
      const res = await fetch(`/api/sales?project=${encodeURIComponent(project)}`);
      const body = (await res.json().catch(() => null)) as
        | { rows?: SalesRow[]; error?: string }
        | null;
      if (!res.ok) {
        setBanner(body?.error ?? "Gagal memuat data");
        return;
      }
      setRows(body?.rows ?? []);
      setActiveProject(project);
      setBanner(null);
    } catch {
      setBanner("Koneksi bermasalah — coba lagi");
    } finally {
      loadingRef.current = false;
      setLoadingRows(false);
    }
  }, []);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  useEffect(() => {
    if (initialProject) loadRows(initialProject);
  }, [initialProject, loadRows]);

  const info = useMemo(
    () => analyzeRows((rows ?? []).map((r) => r.payload)),
    [rows],
  );

  // agregat per bulan — urut lama → baru
  const monthAggs: MonthAgg[] = useMemo(() => {
    if (!rows || rows.length === 0) return [];
    const months = monthsOfRows(rows, info.dateKey); // baru → lama
    const asc = [...months].reverse();
    const out: MonthAgg[] = [];
    for (const m of asc) {
      const mRows = rows.filter((r) => monthOfRow(r, info.dateKey) === m);
      const total = sumOf(mRows.map((r) => r.payload), info.valueKey) ?? mRows.length;
      out.push({ month: m, total, count: mRows.length, delta: null });
    }
    for (let i = 1; i < out.length; i++) {
      const prev = out[i - 1].total;
      const cur = out[i].total;
      out[i].delta = prev > 0 ? (cur - prev) / prev : null;
    }
    return out;
  }, [rows, info]);

  const fmtValue = (v: number) =>
    info.valueIsCurrency ? formatRupiah(v) : formatNumber(v);

  const grandTotal = monthAggs.reduce((s, m) => s + m.total, 0);
  const bestMonth = useMemo(
    () => (monthAggs.length ? monthAggs.reduce((a, b) => (b.total > a.total ? b : a)) : null),
    [monthAggs],
  );
  const avgPerMonth = monthAggs.length ? grandTotal / monthAggs.length : 0;
  const showData = rows !== null && rows.length > 0;

  // Export laporan (CSV / XLSX) — dirakit di browser
  function reportMatrix(): (string | number)[][] {
    const header = ["Bulan", "Transaksi", "Total", "Rata-rata per transaksi", "Perubahan vs bulan lalu"];
    const body = monthAggs.map((m) => [
      monthLabel(m.month),
      m.count,
      Math.round(m.total),
      m.count > 0 ? Math.round(m.total / m.count) : 0,
      m.delta === null ? "" : `${m.delta >= 0 ? "+" : ""}${Math.round(m.delta * 100)}%`,
    ]);
    return [header, ...body];
  }

  function exportReportCsv() {
    if (!monthAggs.length) return;
    const csv = reportMatrix()
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(";"))
      .join("\r\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `salesdeck_laporan_${(activeProject ?? "project").replace(/[^A-Za-z0-9._-]/g, "_")}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    show("Laporan bulanan diunduh (CSV)");
  }

  async function exportReportXlsx() {
    if (!monthAggs.length) return;
    try {
      const XLSX = await import("xlsx");
      const ws = XLSX.utils.aoa_to_sheet(reportMatrix());
      ws["!cols"] = [
        { wch: 18 }, { wch: 12 }, { wch: 16 }, { wch: 24 }, { wch: 22 },
      ];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Laporan Bulanan");
      XLSX.writeFile(
        wb,
        `salesdeck_laporan_${(activeProject ?? "project").replace(/[^A-Za-z0-9._-]/g, "_")}.xlsx`,
      );
      show("Laporan bulanan diunduh (Excel)");
    } catch {
      show("Gagal membuat file Excel — coba lagi", true);
    }
  }

  void role; // laporan bisa dilihat semua role

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Laporan Bulanan</h1>
          <p className="sub">
            Total, jumlah transaksi, dan pertumbuhan tiap bulan — siap di-export untuk
            laporan manajemen.
          </p>
        </div>
        <div className="actions">
          <button
            className="iconbtn"
            title="Muat ulang project"
            onClick={() => (activeProject ? loadRows(activeProject) : loadProjects())}
          >
            <IconRefresh size={16} />
          </button>
        </div>
      </div>

      {banner && <Banner>{banner}</Banner>}

      <div className="card" style={{ marginBottom: 14 }}>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end" }}>
          <div className="field" style={{ minWidth: 240, flex: "1 1 260px" }}>
            <label className="lbl" htmlFor="lap-project">Project</label>
            <select
              id="lap-project"
              value={selected}
              onChange={(e) => setSelected(e.target.value)}
              disabled={loadingProjects}
            >
              <option value="">
                {loadingProjects ? "Memuat project…" : "— pilih project —"}
              </option>
              {projects.map((p) => (
                <option key={p.idProject} value={p.idProject}>
                  {p.name || p.idProject} · {p.dataCount} baris
                </option>
              ))}
            </select>
          </div>
          <button
            className="btn btn-primary"
            onClick={() => selected && loadRows(selected)}
            disabled={!selected || loadingRows}
          >
            {loadingRows ? "Memuat…" : "Tampilkan laporan"}
          </button>
          {showData && (
            <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
              <button className="btn btn-ghost btn-small" onClick={exportReportCsv}>
                <IconDownload size={14} /> CSV
              </button>
              <button className="btn btn-ghost btn-small" onClick={exportReportXlsx}>
                <IconDownload size={14} /> Excel
              </button>
            </div>
          )}
        </div>
      </div>

      {!projectsLoaded && loadingProjects ? (
        <LoadingGhost label="Memuat project…" />
      ) : projectsLoaded && projects.length === 0 ? (
        <EmptyState title="Belum ada project">
          Buka halaman <Link href="/project"><b>Project</b></Link> untuk menambah project baru.
        </EmptyState>
      ) : !activeProject ? (
        <EmptyState title="Pilih project dulu">
          Pilih project di atas, lalu klik <b>Tampilkan laporan</b> untuk melihat rekap
          bulan-per-bulan.
        </EmptyState>
      ) : loadingRows ? (
        <LoadingGhost />
      ) : !showData ? (
        <EmptyState title={`Belum ada data untuk “${activeProject}”`}>
          Jalankan query-nya di Drivebase lalu kirim hasilnya ke SalesDeck.
        </EmptyState>
      ) : (
        <>
          <section className="sum-strip" style={{ marginBottom: 14 }}>
            <div className="sum-item accent">
              <span className="k">Total semua periode</span>
              <span className="v">{fmtValue(grandTotal)}</span>
              <span className="n">{monthAggs.length} bulan data</span>
            </div>
            <div className="sum-item">
              <span className="k">Rata-rata per bulan</span>
              <span className="v">{fmtValue(avgPerMonth)}</span>
              <span className="n">rata-rata dari {monthAggs.length} bulan</span>
            </div>
            <div className="sum-item">
              <span className="k">Bulan terbaik</span>
              <span className="v" style={{ fontSize: 17 }}>
                {bestMonth ? monthLabel(bestMonth.month) : "—"}
              </span>
              <span className="n">
                {bestMonth ? fmtValue(bestMonth.total) : "—"}
              </span>
            </div>
            <div className="sum-item">
              <span className="k">Perubahan bulan terakhir</span>
              <span className="v" style={{ fontSize: 17 }}>
                {monthAggs.length > 1 && monthAggs[monthAggs.length - 1].delta !== null
                  ? `${monthAggs[monthAggs.length - 1].delta! >= 0 ? "+" : ""}${Math.round(
                      monthAggs[monthAggs.length - 1].delta! * 100,
                    )}%`
                  : "—"}
              </span>
              <span className="n">vs bulan sebelumnya</span>
            </div>
          </section>

          <section className="card" style={{ marginBottom: 14 }}>
            <div className="card-head">
              <div>
                <h2>Total penjualan per bulan</h2>
                <span className="sub">
                  {info.valueKey ? `agregat dari kolom ${info.valueKey}` : "jumlah baris per bulan"}
                </span>
              </div>
              <span className="chip accent">
                <IconChart size={14} /> {monthAggs.length} bulan
              </span>
            </div>
            <MonthChart
              points={monthAggs.map((m) => ({ label: m.month, value: m.total }))}
              currency={info.valueIsCurrency}
            />
          </section>

          <section className="table-card">
            <div className="table-head">
              <div>
                <h2>Rekap bulan-per-bulan</h2>
                <span className="count num">{monthAggs.length} bulan</span>
              </div>
            </div>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Bulan</th>
                    <th>Transaksi</th>
                    <th>Total</th>
                    <th>Rata-rata / transaksi</th>
                    <th>Perubahan</th>
                  </tr>
                </thead>
                <tbody>
                  {[...monthAggs].reverse().map((m) => (
                    <tr key={m.month}>
                      <td>
                        <b>{monthLabel(m.month)}</b>
                      </td>
                      <td className="num">{formatNumber(m.count)}</td>
                      <td className="num">{fmtValue(m.total)}</td>
                      <td className="num">
                        {m.count > 0 ? fmtValue(m.total / m.count) : "—"}
                      </td>
                      <td>
                        {m.delta === null ? (
                          <span className="muted">—</span>
                        ) : (
                          <span className={m.delta >= 0 ? "delta up" : "delta down"}>
                            {m.delta >= 0 ? "▲" : "▼"} {Math.abs(Math.round(m.delta * 100))}%
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="table-foot">
              <span>
                <IconTrophy size={13} style={{ verticalAlign: "-2px", marginRight: 6 }} />
                Bulan terbaik: {bestMonth ? `${monthLabel(bestMonth.month)} — ${fmtValue(bestMonth.total)}` : "—"}
              </span>
              <span>Export ke CSV / Excel dari tombol di panel atas</span>
            </div>
          </section>
        </>
      )}

      {node}
    </>
  );
}
