"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CategoryBars, SalesChart, type ChartMode } from "./charts";
import { Banner, ConfirmDialog, EmptyState, LoadingGhost, Stat, useToast } from "./ui";
import { IconChart, IconReceipt, IconRefresh, IconTable, IconWallet } from "./icons";
import {
  aggregateByCategory,
  aggregateByDay,
  analyzeRows,
  formatDate,
  formatNumber,
  formatRupiah,
  monthLabel,
  monthOfRow,
  monthsOfRows,
  sumOf,
} from "@/lib/format";
import type { SalesProject, SalesRow } from "@/lib/types";

const CHART_MODES: { key: ChartMode; label: string }[] = [
  { key: "line", label: "Garis" },
  { key: "area", label: "Area" },
  { key: "bar", label: "Batang" },
];

export default function DashboardView({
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

  const [month, setMonth] = useState("");
  const [chartMode, setChartMode] = useState<ChartMode>("area");
  const [banner, setBanner] = useState<string | null>(null);
  const [confirmMonth, setConfirmMonth] = useState<string | null>(null);
  const [deletingMonth, setDeletingMonth] = useState(false);

  const isAdmin = role === "admin";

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
      setMonth("");
      setBanner(null);
    } catch {
      setBanner("Koneksi bermasalah — coba lagi");
    } finally {
      setLoadingRows(false);
    }
  }, []);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  useEffect(() => {
    if (initialProject) loadRows(initialProject);
  }, [initialProject, loadRows]);

  // ----- analysis over the month-filtered rows -----
  const info = useMemo(
    () => analyzeRows((rows ?? []).map((r) => r.payload)),
    [rows],
  );
  const months = useMemo(
    () => (rows ? monthsOfRows(rows, info.dateKey) : []),
    [rows, info.dateKey],
  );
  const filteredRows = useMemo(() => {
    if (!rows || !month) return rows ?? [];
    return rows.filter((r) => monthOfRow(r, info.dateKey) === month);
  }, [rows, month, info.dateKey]);

  const payloads = useMemo(() => filteredRows.map((r) => r.payload), [filteredRows]);
  const dayPoints = useMemo(
    () => aggregateByDay(payloads, info.dateKey, info.valueKey),
    [payloads, info.dateKey, info.valueKey],
  );
  const catPoints = useMemo(
    () => aggregateByCategory(payloads, info.categoryKey, info.valueKey).slice(0, 6),
    [payloads, info.categoryKey, info.valueKey],
  );
  const totalValue = useMemo(() => sumOf(payloads, info.valueKey), [payloads, info.valueKey]);
  const bestDay = useMemo(() => {
    if (dayPoints.length === 0) return null;
    return dayPoints.reduce((a, b) => (b.value > a.value ? b : a));
  }, [dayPoints]);

  const fmtValue = (v: number) =>
    info.valueIsCurrency ? formatRupiah(v) : formatNumber(v);

  const showData = rows !== null && rows.length > 0;
  const monthNote = month ? monthLabel(month) : "Semua bulan";

  async function handleDeleteMonth() {
    if (!confirmMonth || !activeProject) return;
    setDeletingMonth(true);
    try {
      const res = await fetch("/api/sales/delete-month", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ project: activeProject, month: confirmMonth }),
      });
      const body = (await res.json().catch(() => null)) as
        | { deleted?: number; error?: string }
        | null;
      if (!res.ok) {
        setBanner(body?.error ?? "Gagal menghapus data bulanan");
        return;
      }
      show(`${body?.deleted ?? 0} baris dari ${monthLabel(confirmMonth)} dihapus — kirim ulang dari Drivebase untuk memulihkan`);
      setConfirmMonth(null);
      setMonth("");
      await loadRows(activeProject);
      loadProjects();
    } catch {
      setBanner("Koneksi bermasalah — coba lagi");
    } finally {
      setDeletingMonth(false);
    }
  }

  const recent = useMemo(() => {
    if (!filteredRows.length) return [];
    const sorted = [...filteredRows].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
    return sorted.slice(0, 5);
  }, [filteredRows]);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Dashboard</h1>
          <p className="sub">
            Ringkasan penjualan yang dikirim dari Drivebase{activeProject ? ` — project ${activeProject}` : ""}.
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

      {/* ----- toolbar: project + bulan + lihat data ----- */}
      <div className="card" style={{ marginBottom: 14 }}>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end" }}>
          <div className="field" style={{ minWidth: 240, flex: "1 1 260px" }}>
            <label className="lbl" htmlFor="project">Project</label>
            <select
              id="project"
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
          <div className="field" style={{ minWidth: 190, flex: "0 1 190px" }}>
            <label className="lbl" htmlFor="month">Bulan</label>
            <select
              id="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              disabled={!showData || months.length === 0}
            >
              <option value="">Semua bulan</option>
              {months.map((m) => (
                <option key={m} value={m}>
                  {monthLabel(m)}
                </option>
              ))}
            </select>
          </div>
          <button
            className="btn btn-primary"
            onClick={() => selected && loadRows(selected)}
            disabled={!selected || loadingRows}
          >
            {loadingRows ? "Memuat…" : "Lihat Data"}
          </button>
          {isAdmin && month && (
            <button
              className="btn btn-danger"
              onClick={() => setConfirmMonth(month)}
              style={{ marginLeft: "auto" }}
            >
              Hapus data {monthLabel(month)}
            </button>
          )}
        </div>
      </div>

      {!projectsLoaded && loadingProjects ? (
        <LoadingGhost label="Memuat project…" />
      ) : projectsLoaded && projects.length === 0 ? (
        <EmptyState title="Belum ada project">
          Buka halaman <Link href="/proyek"><b>Proyek</b></Link> untuk menambah project baru —
          id_project harus sama dengan literal di SQL command di Drivebase
          (mis. <code>&apos;coratcoret&apos; AS id_project</code>).
        </EmptyState>
      ) : !activeProject ? (
        <EmptyState title="Pilih project dulu">
          Pilih project di atas, lalu klik <b>Lihat Data</b> untuk menampilkan total penjualan,
          grafik, dan detailnya.
        </EmptyState>
      ) : loadingRows ? (
        <LoadingGhost />
      ) : !showData ? (
        <EmptyState title={`Belum ada data untuk “${activeProject}”`}>
          Jalankan query-nya di Drivebase lalu klik <b>Kirim</b> — baris yang dikirim
          otomatis muncul di sini.
        </EmptyState>
      ) : (
        <>
          {/* ----- stats ----- */}
          <section className="stat-grid">
            <Stat
              k="Total penjualan"
              accent
              icon={<IconWallet size={15} />}
              value={totalValue !== null ? fmtValue(totalValue) : "—"}
              note={month ? monthNote : info.valueKey ? `kolom ${info.valueKey}` : "kolom nilai tidak terdeteksi"}
            />
            <Stat
              k="Transaksi"
              icon={<IconReceipt size={15} />}
              value={formatNumber(filteredRows.length)}
              note={month ? `dari ${rows!.length} baris total` : "baris data terkirim"}
            />
            <Stat
              k="Rata-rata"
              icon={<IconChart size={15} />}
              value={
                totalValue !== null && filteredRows.length > 0
                  ? fmtValue(totalValue / filteredRows.length)
                  : "—"
              }
              note="per transaksi"
            />
            <Stat
              k="Hari terbaik"
              icon={<IconTable size={15} />}
              small
              value={bestDay ? formatDate(bestDay.label) : "—"}
              note={bestDay ? fmtValue(bestDay.value) : "kolom tanggal tidak terdeteksi"}
            />
          </section>

          {/* ----- chart + kategori ----- */}
          <section className="chart-grid">
            <div className="card">
              <div className="card-head">
                <div>
                  <h2>Grafik penjualan</h2>
                  <span className="sub">
                    {dayPoints.length > 0
                      ? `agregat harian · ${monthNote}`
                      : "butuh kolom tanggal"}
                  </span>
                </div>
                <div className="seg" role="tablist" aria-label="Tipe grafik">
                  {CHART_MODES.map((m) => (
                    <button
                      key={m.key}
                      className={chartMode === m.key ? "on" : ""}
                      onClick={() => setChartMode(m.key)}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
              {dayPoints.length > 0 ? (
                <SalesChart points={dayPoints} currency={info.valueIsCurrency} mode={chartMode} />
              ) : (
                <p className="chart-note">
                  Data tidak punya kolom tanggal (mis. date_trans), jadi tren harian tidak
                  bisa digambar.
                </p>
              )}
            </div>

            <div className="card">
              <div className="card-head">
                <div>
                  <h2>Rincian per kategori</h2>
                  <span className="sub">
                    {catPoints.length > 0
                      ? `per ${info.categoryKey} · top ${catPoints.length}`
                      : "butuh kolom kategori"}
                  </span>
                </div>
              </div>
              {catPoints.length > 0 ? (
                <CategoryBars items={catPoints} currency={info.valueIsCurrency} />
              ) : (
                <p className="chart-note">
                  Data tidak punya kolom kategori (mis. pelanggan, produk, status).
                </p>
              )}
            </div>
          </section>

          {/* ----- transaksi terbaru ----- */}
          <section className="table-card">
            <div className="table-head">
              <div>
                <h2>Transaksi terbaru</h2>
                <span className="count num">
                  {filteredRows.length} baris · {monthNote}
                </span>
              </div>
              <div className="tools">
                <Link href={`/transaksi?project=${encodeURIComponent(activeProject)}`} className="btn btn-ghost btn-small">
                  Lihat semua transaksi
                </Link>
              </div>
            </div>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    {info.columns.slice(0, 5).map((c) => (
                      <th key={c}>{c}</th>
                    ))}
                    <th>Diterima</th>
                  </tr>
                </thead>
                <tbody>
                  {recent.map((row) => (
                    <tr key={row.id}>
                      {info.columns.slice(0, 5).map((c) => (
                        <td key={c} title={String(row.payload[c] ?? "")}>
                          {String(row.payload[c] ?? "—").slice(0, 60)}
                        </td>
                      ))}
                      <td className="muted">{new Date(row.createdAt).toLocaleString("id-ID")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {confirmMonth && (
        <ConfirmDialog
          title={`Hapus data ${monthLabel(confirmMonth)}?`}
          body={
            <>
              Semua baris project <b>{activeProject}</b> di bulan {monthLabel(confirmMonth)}{" "}
              akan dihapus dari SalesDeck. Data asli di Drivebase tetap aman — kirim ulang
              dari Drivebase untuk memulihkannya.
            </>
          }
          confirmLabel="Hapus bulan ini"
          busy={deletingMonth}
          onConfirm={handleDeleteMonth}
          onClose={() => !deletingMonth && setConfirmMonth(null)}
        />
      )}

      {node}
    </>
  );
}
