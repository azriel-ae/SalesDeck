"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Banner, EmptyState, LoadingGhost, Stat, useToast } from "./ui";
import {
  IconContact,
  IconDownload,
  IconRefresh,
  IconSearch,
  IconTrophy,
} from "./icons";
import {
  aggregateByCategory,
  analyzeRows,
  formatDate,
  formatNumber,
  formatRupiah,
  toNumber,
  toDate,
  monthOf,
} from "@/lib/format";
import type { SalesProject, SalesRow } from "@/lib/types";

const CUSTOMER_RE = /(pelanggan|customer|client|pembeli|konsumen|buyer|nama_toko|toko)/i;
const PRODUCT_RE = /(produk|product|barang|item|kategori|category|metode|tipe|status)/i;

interface CustomerAgg {
  name: string;
  total: number;
  count: number;
  last: string | null;
}

export default function PelangganView({
  role,
  initialProject,
}: {
  role: "admin" | "staff";
  initialProject: string;
}) {
  void role; // sama untuk admin & staff — hanya baca
  const { toast, show, node } = useToast();

  const [projects, setProjects] = useState<SalesProject[]>([]);
  const [selected, setSelected] = useState(initialProject);
  const [projectsLoaded, setProjectsLoaded] = useState(false);
  const [loadingProjects, setLoadingProjects] = useState(false);

  const [rows, setRows] = useState<SalesRow[] | null>(null);
  const [activeProject, setActiveProject] = useState<string | null>(null);
  const [loadingRows, setLoadingRows] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  const [tab, setTab] = useState<"pelanggan" | "produk">("pelanggan");
  const [search, setSearch] = useState("");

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

  const fmtValue = (v: number) =>
    info.valueIsCurrency ? formatRupiah(v) : formatNumber(v);

  // ---- deteksi kolom pelanggan -------------------------------------------
  const customerKey = useMemo(() => {
    if (!rows || rows.length === 0) return null;
    const columns = info.columns;
    return (
      columns.find((k) => CUSTOMER_RE.test(k) && rows.some((r) => String(r.payload[k] ?? "").trim() !== "")) ??
      info.categoryKey
    );
  }, [rows, info]);

  // ---- deteksi kolom produk/kategori (dipisah dari kolom pelanggan) ------
  const productKey = useMemo(() => {
    if (!rows || rows.length === 0) return null;
    const cols = info.columns;
    return (
      cols.find((k) => PRODUCT_RE.test(k) && k !== customerKey) ??
      (info.categoryKey !== customerKey ? info.categoryKey : null)
    );
  }, [rows, info, customerKey]);

  // ---- agregasi per pelanggan ---------------------------------------------
  const customers = useMemo<CustomerAgg[]>(() => {
    if (!rows || !customerKey) return [];
    const map = new Map<string, CustomerAgg>();
    for (const r of rows) {
      const raw = r.payload[customerKey];
      const name =
        raw === null || raw === undefined || String(raw).trim() === ""
          ? "(tanpa nama)"
          : String(raw).trim();
      const v = info.valueKey ? (toNumber(r.payload[info.valueKey]) ?? 0) : 1;
      const cur = map.get(name) ?? { name, total: 0, count: 0, last: null };
      cur.total += v;
      cur.count += 1;
      const d = info.dateKey ? toDate(r.payload[info.dateKey]) : toDate(r.createdAt);
      if (d && (!cur.last || d.getTime() > new Date(cur.last).getTime())) {
        cur.last = d.toISOString();
      }
      map.set(name, cur);
    }
    return [...map.values()].sort((a, b) => b.total - a.total);
  }, [rows, customerKey, info]);

  const thisMonth = monthOf(new Date());
  const activeThisMonth = customers.filter((c) => c.last && c.last.slice(0, 7) === thisMonth).length;
  const repeat = customers.filter((c) => c.count > 1).length;
  const repeatRate = customers.length ? Math.round((repeat / customers.length) * 100) : null;
  const avgPerTx =
    info.valueKey && rows && rows.length ? rows.reduce((s, r) => s + (toNumber(r.payload[info.valueKey!]) ?? 0), 0) / rows.length : null;
  const topName = customers[0]?.name ?? null;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customers.slice(0, 50);
    return customers.filter((c) => c.name.toLowerCase().includes(q)).slice(0, 50);
  }, [customers, search]);

  // ---- produk / kategori ---------------------------------------------------
  const categories = useMemo(
    () => aggregateByCategory((rows ?? []).map((r) => r.payload), productKey, info.valueKey),
    [rows, productKey, info.valueKey],
  );
  const categoryMax = Math.max(1, ...categories.map((c) => c.value));
  const categoryTotal = categories.reduce((s, c) => s + c.value, 0);

  function exportCustomersCsv() {
    if (customers.length === 0) return;
    const header = ["peringkat", "nama", "total", "jumlah_transaksi", "rata_rata", "terakhir"];
    const body = customers.map((c, i) => [
      i + 1,
      c.name,
      info.valueIsCurrency ? Math.round(c.total) : c.total,
      c.count,
      c.count > 0 ? Math.round((c.total / c.count) * 100) / 100 : 0,
      c.last ? formatDate(c.last) : "",
    ]);
    const csv = [header, ...body]
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(";"))
      .join("\r\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `salesdeck_pelanggan_${(activeProject ?? "project").replace(/[^A-Za-z0-9._-]/g, "_")}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    show("Daftar pelanggan diunduh (CSV)");
  }

  const showData = rows !== null;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Pelanggan</h1>
          <p className="sub">
            Kenali pembeli terbesarmu — frekuensi, nilai belanja, dan kapan terakhir mereka
            belanja, semuanya dihitung dari data project.
          </p>
        </div>
        <div className="actions">
          {customers.length > 0 && (
            <button className="btn btn-ghost" onClick={exportCustomersCsv}>
              <IconDownload size={15} /> Ekspor CSV
            </button>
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

      <div className="card" style={{ marginBottom: 14 }}>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end" }}>
          <div className="field" style={{ minWidth: 240, flex: "1 1 260px" }}>
            <label className="lbl" htmlFor="pg-project">Project</label>
            <select
              id="pg-project"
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
            {loadingRows ? "Memuat…" : "Analisis"}
          </button>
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
          Pilih project di atas, lalu klik <b>Analisis</b> untuk melihat profil pelanggannya.
        </EmptyState>
      ) : loadingRows ? (
        <LoadingGhost />
      ) : !showData ? null : (
        <>
          {/* ---------------- statistik pelanggan ---------------- */}
          <section className="stat-grid">
            <Stat
              k="Pelanggan terdeteksi"
              icon={<IconContact size={15} />}
              value={formatNumber(customers.length)}
              note={customerKey ? `dari kolom ${customerKey}` : "kolom pelanggan belum terdeteksi"}
            />
            <Stat
              k="Aktif bulan ini"
              accent
              icon={<IconTrophy size={15} />}
              value={formatNumber(activeThisMonth)}
              note="transaksi terakhir bulan ini"
            />
            <Stat
              k="Repeat customer"
              icon={<IconRefresh size={15} />}
              value={repeatRate !== null ? `${repeatRate}%` : "—"}
              note={`${repeat} dari ${customers.length} belanja lebih dari sekali`}
            />
            <Stat
              k="Rata-rata per transaksi"
              icon={<IconDownload size={15} />}
              value={avgPerTx !== null ? fmtValue(avgPerTx) : "—"}
              note={topName ? `terbesar: ${topName}` : "—"}
              small
            />
          </section>

          {/* ---------------- tab pelanggan / produk ---------------- */}
          {customers.length === 0 && categories.length === 0 ? (
            <EmptyState title="Data belum cukup untuk dianalisis">
              Kirim baris data dari Drivebase terlebih dahulu — kolom pelanggan atau kategori
              akan terdeteksi otomatis.
            </EmptyState>
          ) : (
            <>
              {customers.length > 0 && categories.length > 0 && (
                <div className="pg-tabs" role="tablist">
                  <button
                    role="tab"
                    aria-selected={tab === "pelanggan"}
                    className={tab === "pelanggan" ? "pg-tab on" : "pg-tab"}
                    onClick={() => setTab("pelanggan")}
                  >
                    <IconContact size={15} /> Top Pelanggan
                  </button>
                  <button
                    role="tab"
                    aria-selected={tab === "produk"}
                    className={tab === "produk" ? "pg-tab on" : "pg-tab"}
                    onClick={() => setTab("produk")}
                  >
                    <IconTrophy size={15} /> Produk &amp; Kategori
                  </button>
                </div>
              )}

              {customers.length > 0 && tab === "pelanggan" && (
                <section className="card pg-table-card">
                  <div className="pg-table-head">
                    <div className="field" style={{ margin: 0, flex: "1 1 220px" }}>
                      <div className="pg-search">
                        <IconSearch size={15} />
                        <input
                          type="search"
                          placeholder="cari nama pelanggan…"
                          value={search}
                          onChange={(e) => setSearch(e.target.value)}
                          aria-label="Cari pelanggan"
                        />
                      </div>
                    </div>
                    <span className="hint">
                      {filtered.length} dari {customers.length} pelanggan
                    </span>
                  </div>
                  <div className="table-scroll">
                    <table className="tbl pg-tbl">
                      <thead>
                        <tr>
                          <th className="num">#</th>
                          <th>Pelanggan</th>
                          <th className="num">Total</th>
                          <th className="num">Transaksi</th>
                          <th className="num">Rata-rata</th>
                          <th>Terakhir</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filtered.map((c, i) => {
                          const rank = search ? null : customers.indexOf(c) + 1;
                          return (
                            <tr key={c.name}>
                              <td className="num">
                                {rank !== null && rank <= 3 ? (
                                  <span className={`pg-medal m${rank}`}>
                                    {rank === 1 ? <IconTrophy size={13} /> : rank}
                                  </span>
                                ) : (
                                  <span className="pg-rank">{rank}</span>
                                )}
                              </td>
                              <td className="pg-name">{c.name}</td>
                              <td className="num pg-strong">{fmtValue(c.total)}</td>
                              <td className="num">{formatNumber(c.count)}</td>
                              <td className="num">
                                {c.count > 0 ? fmtValue(c.total / c.count) : "—"}
                              </td>
                              <td className="pg-date">{c.last ? formatDate(c.last) : "—"}</td>
                            </tr>
                          );
                        })}
                        {filtered.length === 0 && (
                          <tr>
                            <td colSpan={6} className="empty-note">
                              Tidak ada pelanggan yang cocok dengan “{search}”.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}

              {categories.length > 0 && tab === "produk" && (
                <section className="card pg-cat-card">
                  <div className="pg-table-head">
                    <b>Peringkat {productKey ?? "kategori"}</b>
                    <span className="hint">{categories.length} kategori terdeteksi</span>
                  </div>
                  <ol className="pg-cat-list">
                    {categories.slice(0, 12).map((c, i) => {
                      const share = categoryTotal ? (c.value / categoryTotal) * 100 : 0;
                      return (
                        <li key={c.label} className="pg-cat">
                          <span className="pg-cat-rank num">{i + 1}</span>
                          <span className="pg-cat-name" title={c.label}>{c.label}</span>
                          <span className="pg-cat-bar" aria-hidden="true">
                            <span
                              className="pg-cat-fill"
                              style={{ width: `${Math.max(4, (c.value / categoryMax) * 100)}%` }}
                            />
                          </span>
                          <span className="pg-cat-val num">
                            {info.valueIsCurrency ? formatRupiah(c.value) : formatNumber(c.value)}
                          </span>
                          <span className="pg-cat-share num">{Math.round(share)}%</span>
                        </li>
                      );
                    })}
                  </ol>
                </section>
              )}
            </>
          )}

          <p className="hint" style={{ marginTop: 16 }}>
            Kolom yang terdeteksi: {customerKey ?? "—"} (pelanggan)
            {info.valueKey ? `, ${info.valueKey} (nilai)` : ""}
            {info.dateKey ? `, ${info.dateKey} (tanggal)` : ""}
            {productKey ? `, ${productKey} (kategori)` : ""}.
          </p>
        </>
      )}

      {node}
    </>
  );
}
