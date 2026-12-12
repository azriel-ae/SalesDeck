"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { CategoryBars, CategoryDonut, SalesChart, exportChartPng, type ChartMode } from "./charts";
import { Banner, ConfirmDialog, EmptyState, LoadingGhost, Stat, useToast } from "./ui";
import { IconChart, IconDownload, IconReceipt, IconRefresh, IconTrophy, IconWallet, IconArrowUp } from "./icons";
import {
  aggregateByCategory,
  aggregateByDay,
  analyzeRows,
  formatDate,
  formatDateTime,
  formatNumber,
  formatRupiah,
  monthLabel,
  monthOf,
  monthOfRow,
  monthsOfRows,
  prevMonthKey,
  sumOf,
  toNumber,
} from "@/lib/format";
import type { SalesProject, SalesRow } from "@/lib/types";

const CHART_MODES: { key: ChartMode; label: string }[] = [
  { key: "line", label: "Garis" },
  { key: "area", label: "Area" },
  { key: "bar", label: "Batang" },
];

const REFRESH_MS = 30_000;

/** Mini tren di kartu hero — garis lembut, tanpa axis. */
function Sparkline({ points }: { points: { label: string; value: number }[] }) {
  if (points.length < 2) return null;
  const W = 280;
  const H = 64;
  const PAD = 6;
  const max = Math.max(...points.map((p) => p.value));
  const min = Math.min(...points.map((p) => p.value));
  const span = max - min || 1;
  const x = (i: number) => PAD + (i * (W - 2 * PAD)) / (points.length - 1);
  const y = (v: number) => H - PAD - ((v - min) / span) * (H - 2 * PAD);
  const line = points
    .map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`)
    .join(" ");
  const area = `${line} L${x(points.length - 1).toFixed(1)},${H - PAD} L${x(0).toFixed(1)},${H - PAD} Z`;
  return (
    <svg className="spark" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Tren penjualan">
      <defs>
        <linearGradient id="sdSparkFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#4fc08d" stopOpacity="0.25" />
          <stop offset="100%" stopColor="#4fc08d" stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <path d={area} fill="url(#sdSparkFill)" />
      <path
        d={line}
        fill="none"
        stroke="#4fc08d"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        cx={x(points.length - 1)}
        cy={y(points[points.length - 1].value)}
        r="3"
        fill="#4fc08d"
      />
    </svg>
  );
}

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
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const [month, setMonth] = useState("");
  const [chartMode, setChartMode] = useState<ChartMode>("area");
  const [banner, setBanner] = useState<string | null>(null);
  const [confirmMonth, setConfirmMonth] = useState<string | null>(null);
  const [deletingMonth, setDeletingMonth] = useState(false);

  // new feature state
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [recentMode, setRecentMode] = useState<"baru" | "besar">("baru");

  const isAdmin = role === "admin";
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

  const loadRows = useCallback(async (project: string, silent = false) => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    setLoadingRows(!silent);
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
      if (!silent) setMonth("");
      setBanner(null);
      setLastUpdated(new Date());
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

  // auto-refresh: silently re-fetch every 30s while the toggle is on
  useEffect(() => {
    if (!autoRefresh || !activeProject) return;
    const id = setInterval(() => {
      if (!loadingRef.current) loadRows(activeProject, true);
    }, REFRESH_MS);
    return () => clearInterval(id);
  }, [autoRefresh, activeProject, loadRows]);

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

  // ----- MoM growth: selected month vs previous (or newest month vs its previous) -----
  const momDelta = useMemo(() => {
    if (totalValue === null || !info.valueKey || !rows || rows.length === 0) return null;
    let curKey = month;
    let curRows = filteredRows;
    if (!curKey) {
      if (months.length === 0) return null;
      curKey = months[0]; // newest month present
      curRows = rows.filter((r) => monthOfRow(r, info.dateKey) === curKey);
    }
    const prevKey = prevMonthKey(curKey);
    if (!prevKey) return null;
    const prevRows = rows.filter((r) => monthOfRow(r, info.dateKey) === prevKey);
    const prevTotal = sumOf(prevRows.map((r) => r.payload), info.valueKey);
    if (prevTotal === null || prevTotal === 0 || curRows.length === 0) return null;
    const curTotal = sumOf(curRows.map((r) => r.payload), info.valueKey) ?? 0;
    return (curTotal - prevTotal) / prevTotal;
  }, [rows, month, filteredRows, months, info, totalValue]);

  // ----- quick month chips -----
  const thisMonth = monthOf(new Date());
  const lastMonth = prevMonthKey(thisMonth);
  const quickChips = [
    { label: "Semua", value: "" },
    { label: "Bulan ini", value: thisMonth },
    { label: "Bulan lalu", value: lastMonth },
  ];

  const showData = rows !== null && rows.length > 0;

  // ----- automatic insights -----
  const insights = useMemo(() => {
    if (!showData) return [];
    const list: { text: string }[] = [];
    if (catPoints.length > 0 && totalValue && totalValue > 0) {
      const top = catPoints[0];
      const share = Math.round((top.value / totalValue) * 100);
      list.push({ text: `Kategori teratas ${top.label} — ${share}% dari total` });
    }
    if (info.valueKey && filteredRows.length > 0) {
      let best: number | null = null;
      let bestLabel = "";
      for (const r of filteredRows) {
        const v = toNumber(r.payload[info.valueKey!]);
        if (v !== null && (best === null || v > best)) {
          best = v;
          bestLabel = info.categoryKey ? String(r.payload[info.categoryKey] ?? "") : "";
        }
      }
      if (best !== null) {
        list.push({
          text: `Transaksi terbesar ${fmtValue(best)}${bestLabel ? ` — ${bestLabel}` : ""}`,
        });
      }
    }
    if (dayPoints.length > 1 && totalValue) {
      list.push({ text: `Rata-rata harian ${fmtValue(totalValue / dayPoints.length)}` });
    }
    return list.slice(0, 4);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catPoints, totalValue, filteredRows, dayPoints, info, info.valueIsCurrency, showData]);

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

  // recent / biggest transactions for the bottom table
  const recent = useMemo(() => {
    if (!filteredRows.length) return [];
    if (recentMode === "besar" && info.valueKey) {
      const sorted = [...filteredRows].sort(
        (a, b) =>
          (toNumber(b.payload[info.valueKey!]) ?? 0) -
          (toNumber(a.payload[info.valueKey!]) ?? 0),
      );
      return sorted.slice(0, 5);
    }
    const sorted = [...filteredRows].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
    return sorted.slice(0, 5);
  }, [filteredRows, recentMode, info.valueKey]);

  function handleChartPng() {
    const svg = document.querySelector<SVGSVGElement>(".chart-box .trend");
    if (!svg) return;
    try {
      exportChartPng(svg, `grafik-${activeProject ?? "penjualan"}-${month || "semua"}.png`);
      show("Grafik disimpan sebagai PNG");
    } catch {
      show("Gagal menyimpan grafik — coba lagi", true);
    }
  }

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
          {activeProject && (
            <button
              className={autoRefresh ? "live-chip on" : "live-chip"}
              onClick={() => setAutoRefresh((v) => !v)}
              title={`Muat ulang data otomatis tiap ${REFRESH_MS / 1000} detik`}
            >
              <span className="live-dot" />
              {autoRefresh ? "Realtime aktif" : "Realtime"}
            </button>
          )}
          {lastUpdated && (
            <span className="chip" title="Waktu data terakhir dimuat">
              Diperbarui {formatDateTime(lastUpdated)}
            </span>
          )}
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
        {showData && (
          <div className="quick-chips" style={{ marginTop: 14 }}>
            {quickChips.map((q) => (
              <button
                key={q.value}
                className={month === q.value ? "qc on" : "qc"}
                onClick={() => setMonth(q.value)}
              >
                {q.label}
              </button>
            ))}
            <span className="hint" style={{ marginLeft: "auto", alignSelf: "center" }}>
              {filteredRows.length} baris · {monthNote}
            </span>
          </div>
        )}
      </div>

      {!projectsLoaded && loadingProjects ? (
        <LoadingGhost label="Memuat project…" />
      ) : projectsLoaded && projects.length === 0 ? (
        <EmptyState title="Belum ada project">
          Buka halaman <Link href="/project"><b>Project</b></Link> untuk menambah project baru —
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
          {/* ----- hero band: total besar + 3 kartu ----- */}
          <section className="hero-band">
            <div className="hero-card">
              <div className="hero-k">
                <IconWallet size={14} /> Total penjualan
              </div>
              <div className="hero-v num">
                {totalValue !== null ? fmtValue(totalValue) : "—"}
              </div>
              <div className="hero-meta">
                {momDelta != null && Number.isFinite(momDelta) && (
                  <span className={momDelta >= 0 ? "delta up" : "delta down"}>
                    {momDelta >= 0 ? "▲" : "▼"} {Math.abs(Math.round(momDelta * 100))}% vs bulan lalu
                  </span>
                )}
                <span className="hero-n">
                  {month
                    ? monthNote
                    : info.valueKey
                      ? `kolom ${info.valueKey}`
                      : "kolom nilai tidak terdeteksi"}
                </span>
              </div>
              {dayPoints.length > 1 && <Sparkline points={dayPoints} />}
            </div>
            <div className="hero-side">
              <Stat
                k="Transaksi"
                tint="b"
                icon={<IconReceipt size={15} />}
                value={formatNumber(filteredRows.length)}
                note={month ? `dari ${rows!.length} baris total` : "baris data terkirim"}
              />
              <Stat
                k="Rata-rata"
                tint="g"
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
                tint="w"
                icon={<IconTrophy size={15} />}
                small
                value={bestDay ? formatDate(bestDay.label) : "—"}
                note={bestDay ? fmtValue(bestDay.value) : "kolom tanggal tidak terdeteksi"}
              />
            </div>
          </section>

          {/* ----- automatic insights ----- */}
          {insights.length > 0 && (
            <section className="insight-strip">
              {insights.map((ins) => (
                <span key={ins.text} className="ins-chip">
                  <IconArrowUp size={13} />
                  {ins.text}
                </span>
              ))}
            </section>
          )}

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
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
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
                  <button
                    className="iconbtn"
                    title="Simpan grafik sebagai PNG"
                    onClick={handleChartPng}
                    disabled={dayPoints.length === 0}
                  >
                    <IconDownload size={15} />
                  </button>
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
                      ? `per ${info.categoryKey} · porsi & nilai`
                      : "butuh kolom kategori"}
                  </span>
                </div>
              </div>
              {catPoints.length > 0 ? (
                <div className="cat-flex">
                  <CategoryDonut items={catPoints} currency={info.valueIsCurrency} />
                  <CategoryBars items={catPoints} currency={info.valueIsCurrency} />
                </div>
              ) : (
                <p className="chart-note">
                  Data tidak punya kolom kategori (mis. pelanggan, produk, status).
                </p>
              )}
            </div>
          </section>

          {/* ----- transaksi terbaru / terbesar ----- */}
          <section className="table-card">
            <div className="table-head">
              <div>
                <h2>Transaksi terbaru</h2>
                <span className="count num">
                  {filteredRows.length} baris · {monthNote}
                </span>
              </div>
              <div className="tools">
                {info.valueKey && (
                  <div className="seg" role="tablist" aria-label="Urutan transaksi">
                    <button
                      className={recentMode === "baru" ? "on" : ""}
                      onClick={() => setRecentMode("baru")}
                    >
                      Terbaru
                    </button>
                    <button
                      className={recentMode === "besar" ? "on" : ""}
                      onClick={() => setRecentMode("besar")}
                    >
                      Terbesar
                    </button>
                  </div>
                )}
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
