"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import AddProjectDialog from "./AddProjectDialog";
import { CategoryBars, TrendChart } from "./charts";
import type { SalesProject, SalesRow } from "@/lib/types";
import {
  aggregateByCategory,
  aggregateByDay,
  analyzeRows,
  formatCell,
  formatDate,
  formatDateTime,
  formatNumber,
  formatRupiah,
  sumOf,
} from "@/lib/format";

const MAX_TABLE_COLUMNS = 9;

export default function Dashboard({ username }: { username: string }) {
  const router = useRouter();

  const [projects, setProjects] = useState<SalesProject[]>([]);
  const [projectsLoaded, setProjectsLoaded] = useState(false);
  const [selected, setSelected] = useState("");
  const [loadingProjects, setLoadingProjects] = useState(false);

  const [viewRows, setViewRows] = useState<SalesRow[] | null>(null);
  const [viewProject, setViewProject] = useState<string | null>(null);
  const [loadingView, setLoadingView] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [busyAll, setBusyAll] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3800);
    return () => clearTimeout(t);
  }, [toast]);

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

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  const loadView = useCallback(async (project: string) => {
    setLoadingView(true);
    try {
      const res = await fetch(`/api/sales?project=${encodeURIComponent(project)}`);
      const body = (await res.json().catch(() => null)) as
        | { rows?: SalesRow[]; error?: string }
        | null;
      if (!res.ok) {
        setBanner(body?.error ?? "Gagal memuat data");
        return;
      }
      setViewRows(body?.rows ?? []);
      setViewProject(project);
      setBanner(null);
    } catch {
      setBanner("Koneksi bermasalah — coba lagi");
    } finally {
      setLoadingView(false);
    }
  }, []);

  async function handleLihatData() {
    if (selected) await loadView(selected);
  }

  async function handleDeleteRow(row: SalesRow) {
    if (busyId) return;
    if (!window.confirm("Hapus baris ini dari SalesDeck? Data asli di Drivebase tidak tersentuh, dan kirim ulang akan memulihkannya.")) {
      return;
    }
    setBusyId(row.id);
    try {
      const res = await fetch(`/api/sales?id=${encodeURIComponent(row.id)}`, {
        method: "DELETE",
      });
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        setBanner(body?.error ?? "Gagal menghapus baris");
        return;
      }
      setToast("Baris dihapus dari SalesDeck — kirim ulang dari Drivebase untuk memulihkan");
      if (viewProject) await loadView(viewProject);
      loadProjects();
    } catch {
      setBanner("Koneksi bermasalah — coba lagi");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteAll() {
    if (busyAll || !viewProject) return;
    if (
      !window.confirm(
        `Hapus SEMUA data project “${viewProject}” di SalesDeck? Hanya salinan terkirim yang dihapus — data asli di Drivebase aman, dan kirim ulang akan memulihkan.`,
      )
    ) {
      return;
    }
    setBusyAll(true);
    try {
      const res = await fetch(
        `/api/sales?project=${encodeURIComponent(viewProject)}`,
        { method: "DELETE" },
      );
      const body = (await res.json().catch(() => null)) as
        | { deleted?: number; error?: string }
        | null;
      if (!res.ok) {
        setBanner(body?.error ?? "Gagal menghapus data");
        return;
      }
      setToast(`${body?.deleted ?? 0} baris dihapus — kirim ulang dari Drivebase untuk memulihkan`);
      if (viewProject) await loadView(viewProject);
      loadProjects();
    } catch {
      setBanner("Koneksi bermasalah — coba lagi");
    } finally {
      setBusyAll(false);
    }
  }

  function handleCreated(idProject: string) {
    setDialogOpen(false);
    setSelected(idProject);
    setToast(`Project “${idProject}” terdaftar — kirim datanya dari Drivebase, lalu klik Lihat Data`);
    loadProjects();
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  // ----- analysis of the loaded view -----
  const info = useMemo(
    () => analyzeRows(viewRows?.map((r) => r.payload) ?? []),
    [viewRows],
  );
  const dayPoints = useMemo(
    () => aggregateByDay(viewRows?.map((r) => r.payload) ?? [], info.dateKey, info.valueKey),
    [viewRows, info.dateKey, info.valueKey],
  );
  const catPoints = useMemo(
    () =>
      aggregateByCategory(
        viewRows?.map((r) => r.payload) ?? [],
        info.categoryKey,
        info.valueKey,
      ).slice(0, 8),
    [viewRows, info.categoryKey, info.valueKey],
  );
  const totalValue = useMemo(
    () => sumOf(viewRows?.map((r) => r.payload) ?? [], info.valueKey),
    [viewRows, info.valueKey],
  );

  const filteredRows = useMemo(() => {
    const rows = viewRows ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) =>
      Object.values(row.payload).some((v) => String(v ?? "").toLowerCase().includes(q)),
    );
  }, [viewRows, search]);

  const tableColumns = info.columns.slice(0, MAX_TABLE_COLUMNS);
  const hiddenColumns = info.columns.length - tableColumns.length;

  const showData = viewRows !== null && viewRows.length > 0;
  const fmtValue = (v: number) => (info.valueIsCurrency ? formatRupiah(v) : formatNumber(v));

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">SD</span>
          SalesDeck
          <span className="brand-sub">pantau penjualan dari Drivebase</span>
        </div>
        <div className="userbox">
          <span>
            Masuk sebagai <strong>{username}</strong>
          </span>
          <button className="btn btn-ghost btn-small" onClick={handleLogout}>
            Keluar
          </button>
        </div>
      </header>

      {banner && (
        <div className="banner" role="alert">
          {banner}
        </div>
      )}

      <div className="toolbar">
        <div className="field">
          <label htmlFor="project">Project</label>
          <select
            id="project"
            value={selected}
            onChange={(e) => setSelected(e.target.value)}
          >
            <option value="">
              {loadingProjects ? "Memuat project…" : "— pilih project —"}
            </option>
            {projects.map((p) => (
              <option key={p.idProject} value={p.idProject}>
                {p.name} — {p.dataCount} baris
              </option>
            ))}
          </select>
        </div>
        <div className="toolbar-actions">
          <button
            className="btn btn-primary"
            onClick={handleLihatData}
            disabled={!selected || loadingView}
          >
            {loadingView ? "Memuat…" : "Lihat Data"}
          </button>
          <button className="btn btn-ghost" onClick={() => setDialogOpen(true)}>
            + Tambah project
          </button>
          {showData && (
            <button
              className="btn btn-danger-solid"
              onClick={handleDeleteAll}
              disabled={busyAll}
            >
              {busyAll ? "Menghapus…" : "Hapus semua data"}
            </button>
          )}
        </div>
      </div>

      {!projectsLoaded && loadingProjects ? (
        <div className="empty">
          <p>Memuat project…</p>
        </div>
      ) : projectsLoaded && projects.length === 0 ? (
        <div className="empty">
          <h2>Belum ada project</h2>
          <p>
            Klik <strong>+ Tambah project</strong> dan tulis id_project secara
            manual — harus sama dengan literal di SQL command di Drivebase
            (mis. &apos;coratcoret&apos; AS id_project).
          </p>
        </div>
      ) : viewProject === null ? (
        <div className="empty">
          <h2>Pilih project dulu</h2>
          <p>
            Pilih project di dropdown atas, lalu klik{" "}
            <strong>Lihat Data</strong> untuk menampilkan total penjualan dan
            detailnya.
          </p>
        </div>
      ) : !showData ? (
        <div className="empty">
          <h2>Belum ada data untuk “{viewProject}”</h2>
          <p>
            Buka command project ini di Drivebase, jalankan query-nya, lalu
            klik tombol <strong>Kirim</strong>. Baris yang dikirim akan muncul
            di sini otomatis.
          </p>
        </div>
      ) : (
        <>
          <section className="summary-grid">
            <div className="summary summary-accent">
              <div className="k">Total penjualan</div>
              <div className="v num">
                {info.valueKey !== null && totalValue !== null
                  ? fmtValue(totalValue)
                  : "—"}
              </div>
              <div className="n">
                {info.valueKey !== null
                  ? `penjumlahan kolom ${info.valueKey}`
                  : "kolom nilai tidak terdeteksi"}
              </div>
            </div>
            <div className="summary">
              <div className="k">Transaksi</div>
              <div className="v num">{formatNumber(viewRows!.length)}</div>
              <div className="n">baris data terkirim</div>
            </div>
            <div className="summary">
              <div className="k">Rata-rata</div>
              <div className="v num">
                {info.valueKey !== null && totalValue !== null && viewRows!.length > 0
                  ? fmtValue(totalValue / viewRows!.length)
                  : "—"}
              </div>
              <div className="n">per baris</div>
            </div>
            <div className="summary">
              <div className="k">Periode</div>
              <div className="v num" style={{ fontSize: 17 }}>
                {dayPoints.length > 0
                  ? `${formatDate(dayPoints[0].label)} – ${formatDate(
                      dayPoints[dayPoints.length - 1].label,
                    )}`
                  : "—"}
              </div>
              <div className="n">
                {dayPoints.length > 0
                  ? `${dayPoints.length} hari`
                  : "kolom tanggal tidak terdeteksi"}
              </div>
            </div>
          </section>

          <section className="chart-grid">
            <div className="card">
              <div className="chart-head">
                <h2>Total penjualan</h2>
                <span className="sub">
                  {dayPoints.length > 0
                    ? "agregat harian"
                    : "butuh kolom tanggal"}
                </span>
              </div>
              {dayPoints.length > 0 ? (
                <TrendChart points={dayPoints} currency={info.valueIsCurrency} />
              ) : (
                <p className="chart-note">
                  Data tidak punya kolom tanggal (mis. date_trans), jadi tren
                  harian tidak bisa digambar.
                </p>
              )}
            </div>
            <div className="card">
              <div className="chart-head">
                <h2>Detail penjualan</h2>
                <span className="sub">
                  {catPoints.length > 0
                    ? `per ${info.categoryKey} · top ${catPoints.length}`
                    : "butuh kolom kategori"}
                </span>
              </div>
              {catPoints.length > 0 ? (
                <CategoryBars items={catPoints} currency={info.valueIsCurrency} />
              ) : (
                <p className="chart-note">
                  Data tidak punya kolom kategori (mis. pelanggan, produk,
                  status), jadi rincian per kategori tidak bisa digambar.
                </p>
              )}
            </div>
          </section>

          <section className="table-card">
            <div className="table-head">
              <h2>Detail transaksi</h2>
              <span className="count num">
                Menampilkan {filteredRows.length} dari {viewRows!.length} baris
              </span>
              <div className="tools">
                <input
                  type="text"
                  placeholder="Cari di semua kolom…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  aria-label="Cari data"
                />
              </div>
            </div>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    {tableColumns.map((c) => (
                      <th key={c}>{c}</th>
                    ))}
                    <th>Diterima</th>
                    <th aria-label="aksi" />
                  </tr>
                </thead>
                <tbody>
                  {filteredRows.map((row) => (
                    <tr key={row.id}>
                      {tableColumns.map((c) => (
                        <td key={c} title={String(row.payload[c] ?? "")}>
                          {formatCell(row.payload[c])}
                        </td>
                      ))}
                      <td className="muted" title={row.createdAt}>
                        {formatDateTime(row.createdAt)}
                      </td>
                      <td>
                        <button
                          className="row-del"
                          title="Hapus baris ini dari SalesDeck"
                          onClick={() => handleDeleteRow(row)}
                          disabled={busyId !== null}
                        >
                          {busyId === row.id ? "…" : "✕"}
                        </button>
                      </td>
                    </tr>
                  ))}
                  {filteredRows.length === 0 && (
                    <tr>
                      <td
                        colSpan={tableColumns.length + 2}
                        style={{ textAlign: "center", padding: "26px 0" }}
                      >
                        Tidak ada baris yang cocok dengan pencarian.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {hiddenColumns > 0 && (
              <div className="table-head" style={{ borderTop: "1px solid var(--line)" }}>
                <span className="count">
                  +{hiddenColumns} kolom lain disembunyikan agar tabel tetap
                  rapi.
                </span>
              </div>
            )}
          </section>
        </>
      )}

      {dialogOpen && (
        <AddProjectDialog
          onClose={() => setDialogOpen(false)}
          onCreated={handleCreated}
        />
      )}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
