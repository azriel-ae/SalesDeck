"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Banner, ConfirmDialog, EmptyState, LoadingGhost, useToast } from "./ui";
import { IconCopy, IconDownload, IconRefresh, IconSearch, IconTrash, IconX } from "./icons";
import { exportCsv, exportXlsx } from "@/lib/export";
import {
  analyzeRows,
  formatCell,
  formatDate,
  formatDateTime,
  formatNumber,
  formatRupiah,
  monthLabel,
  monthOfRow,
  monthsOfRows,
  sumOf,
  toDate,
  toNumber,
} from "@/lib/format";
import type { SalesProject, SalesRow } from "@/lib/types";

const PAGE_SIZES = [25, 50, 100];

const DONE_WORDS = ["lunas", "paid", "selesai", "done", "complete", "sukses", "berhasil"];

/** Special sort key for the "received at" column (createdAt, not payload). */
const RECEIVED_KEY = "__received";

function StatusChip({ value }: { value: string }) {
  const v = value.trim().toLowerCase();
  if (!v || v === "—") return <span className="muted">—</span>;
  const ok = DONE_WORDS.some((w) => v === w || v.startsWith(w));
  return (
    <span className={ok ? "chip accent" : "chip warn"}>
      {value.trim().length > 16 ? value.trim().slice(0, 16) + "…" : value.trim()}
    </span>
  );
}

export default function TransaksiView({
  role,
  initialProject,
}: {
  role: "admin" | "staff";
  initialProject: string;
}) {
  const { toast, show, node } = useToast();

  const [projects, setProjects] = useState<SalesProject[]>([]);
  const [selected, setSelected] = useState(initialProject);
  const [rows, setRows] = useState<SalesRow[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [month, setMonth] = useState("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmRow, setConfirmRow] = useState<SalesRow | null>(null);

  // new feature state
  const [sort, setSort] = useState<{ col: string; dir: "asc" | "desc" } | null>(null);
  const [detailRow, setDetailRow] = useState<SalesRow | null>(null);

  const searchRef = useRef<HTMLInputElement>(null);

  const isAdmin = role === "admin";

  const loadProjects = useCallback(async () => {
    try {
      const res = await fetch("/api/projects");
      const body = (await res.json().catch(() => null)) as
        | { projects?: SalesProject[]; error?: string }
        | null;
      if (res.ok) setProjects(body?.projects ?? []);
    } catch {
      /* dashboard will surface it */
    }
  }, []);

  const loadRows = useCallback(async (project: string) => {
    setLoading(true);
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
      setBanner(null);
      setPage(1);
    } catch {
      setBanner("Koneksi bermasalah — coba lagi");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  useEffect(() => {
    if (initialProject) loadRows(initialProject);
  }, [initialProject, loadRows]);

  // "/" focuses the search box (unless already typing in a field)
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null;
      const inField =
        t?.tagName === "INPUT" || t?.tagName === "SELECT" || t?.tagName === "TEXTAREA";
      if (e.key === "/" && !inField) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const info = useMemo(
    () => analyzeRows((rows ?? []).map((r) => r.payload)),
    [rows],
  );
  const months = useMemo(
    () => (rows ? monthsOfRows(rows, info.dateKey) : []),
    [rows, info.dateKey],
  );

  // Columns that behave like numbers get right alignment; short status-ish
  // values (lunas / belum / selesai) render as chips.
  const numericCols = useMemo(() => {
    const source = (rows ?? []).map((r) => r.payload);
    return new Set(
      info.columns.filter((c) => {
        if (c === info.dateKey) return false;
        const vals = source.map((p) => p[c]).filter((v) => v !== null && v !== undefined && v !== "");
        if (vals.length === 0) return false;
        const numeric = vals.filter((v) => toNumber(v) !== null).length;
        return numeric / vals.length >= 0.5;
      }),
    );
  }, [rows, info.columns, info.dateKey]);
  const statusCols = useMemo(
    () => new Set(info.columns.filter((c) => /status|status_/i.test(c))),
    [info.columns],
  );

  const filtered = useMemo(() => {
    if (!rows) return [];
    let out = rows;
    if (month) out = out.filter((r) => monthOfRow(r, info.dateKey) === month);
    const q = search.trim().toLowerCase();
    if (q) {
      out = out.filter((row) =>
        Object.values(row.payload).some((v) => String(v ?? "").toLowerCase().includes(q)),
      );
    }
    return out;
  }, [rows, month, search, info.dateKey]);

  // apply column sorting before pagination
  const sorted = useMemo(() => {
    if (!sort) return filtered;
    const out = [...filtered];
    const col = sort.col;
    const isNumeric = numericCols.has(col) && col !== info.dateKey;
    out.sort((a, b) => {
      let cmp = 0;
      if (col === RECEIVED_KEY) {
        cmp =
          (toDate(a.createdAt)?.getTime() ?? 0) -
          (toDate(b.createdAt)?.getTime() ?? 0);
      } else if (isNumeric) {
        cmp =
          (toNumber(a.payload[col]) ?? -Infinity) -
          (toNumber(b.payload[col]) ?? -Infinity);
      } else if (col === info.dateKey) {
        cmp =
          (toDate(a.payload[col])?.getTime() ?? -Infinity) -
          (toDate(b.payload[col])?.getTime() ?? -Infinity);
      } else {
        cmp = String(a.payload[col] ?? "").localeCompare(
          String(b.payload[col] ?? ""),
          "id",
        );
      }
      return sort.dir === "asc" ? cmp : -cmp;
    });
    return out;
  }, [filtered, sort, numericCols, info.dateKey]);

  // ----- ringkasan transaksi -----
  const summary = useMemo(() => {
    if (filtered.length === 0) return null;
    const payloads = filtered.map((r) => r.payload);
    const total = info.valueKey ? sumOf(payloads, info.valueKey) : null;
    const avg = total !== null ? total / filtered.length : null;
    let range: [Date, Date] | null = null;
    if (info.dateKey) {
      let min: Date | null = null;
      let max: Date | null = null;
      for (const p of payloads) {
        const d = toDate(p[info.dateKey!]);
        if (!d) continue;
        if (!min || d < min) min = d;
        if (!max || d > max) max = d;
      }
      if (min && max) range = [min, max];
    }
    return { count: filtered.length, total, avg, range };
  }, [filtered, info]);

  const pageCount = Math.max(1, Math.ceil(sorted.length / perPage));
  const safePage = Math.min(page, pageCount);
  const pageRows = sorted.slice((safePage - 1) * perPage, safePage * perPage);

  const fmtValue = (v: number) =>
    info.valueIsCurrency ? formatRupiah(v) : formatNumber(v);

  function toggleSort(col: string) {
    setSort((s) => {
      if (s?.col !== col) return { col, dir: "desc" };
      if (s.dir === "desc") return { col, dir: "asc" };
      return null;
    });
    setPage(1);
  }

  const exportOpts = {
    project: selected,
    month,
    columns: info.columns,
    valueKey: info.valueKey,
    currency: info.valueIsCurrency,
  };

  async function handleDeleteRow(row: SalesRow) {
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
      show("Baris dihapus dari SalesDeck — kirim ulang dari Drivebase untuk memulihkan");
      setRows((prev) => (prev ? prev.filter((r) => r.id !== row.id) : prev));
    } catch {
      setBanner("Koneksi bermasalah — coba lagi");
    } finally {
      setBusyId(null);
      setConfirmRow(null);
    }
  }

  async function copyJson(row: SalesRow) {
    try {
      await navigator.clipboard.writeText(JSON.stringify(row.payload, null, 2));
      show("JSON baris disalin ke clipboard");
    } catch {
      show("Gagal menyalin — coba lagi", true);
    }
  }

  function doExport(kind: "xlsx" | "csv") {
    if (filtered.length === 0) return;
    try {
      if (kind === "xlsx") exportXlsx({ ...exportOpts, rows: filtered });
      else exportCsv({ ...exportOpts, rows: filtered });
      show(`${filtered.length} baris diekspor ke file ${kind.toUpperCase()}`);
    } catch {
      show("Gagal membuat file — coba lagi", true);
    }
  }

  const sortInd = (col: string) =>
    sort?.col === col ? (sort.dir === "asc" ? "↑" : "↓") : "";

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Detail Transaksi</h1>
          <p className="sub">
            Semua transaksi penjualan yang diterima SalesDeck — sortir kolom, klik baris
            untuk detail, dan export ke Excel/CSV.
          </p>
        </div>
        <div className="actions">
          {rows && rows.length > 0 && (
            <>
              <button className="btn btn-ghost" onClick={() => doExport("xlsx")} disabled={filtered.length === 0}>
                <IconDownload size={16} /> Excel
              </button>
              <button className="btn btn-ghost" onClick={() => doExport("csv")} disabled={filtered.length === 0}>
                <IconDownload size={16} /> CSV
              </button>
            </>
          )}
        </div>
      </div>

      {banner && <Banner>{banner}</Banner>}

      {/* filter bar */}
      <div className="card" style={{ marginBottom: 14 }}>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end" }}>
          <div className="field" style={{ minWidth: 240, flex: "1 1 260px" }}>
            <label className="lbl" htmlFor="t-project">Project</label>
            <select
              id="t-project"
              value={selected}
              onChange={(e) => setSelected(e.target.value)}
            >
              <option value="">— pilih project —</option>
              {projects.map((p) => (
                <option key={p.idProject} value={p.idProject}>
                  {p.name || p.idProject} · {p.dataCount} baris
                </option>
              ))}
            </select>
          </div>
          <div className="field" style={{ minWidth: 170, flex: "0 1 170px" }}>
            <label className="lbl" htmlFor="t-month">Bulan</label>
            <select
              id="t-month"
              value={month}
              onChange={(e) => {
                setMonth(e.target.value);
                setPage(1);
              }}
              disabled={!rows || months.length === 0}
            >
              <option value="">Semua bulan</option>
              {months.map((m) => (
                <option key={m} value={m}>{monthLabel(m)}</option>
              ))}
            </select>
          </div>
          <button
            className="btn btn-primary"
            onClick={() => selected && loadRows(selected)}
            disabled={!selected || loading}
          >
            {loading ? "Memuat…" : "Tampilkan"}
          </button>
          <button
            className="iconbtn"
            title="Muat ulang data"
            onClick={() => selected && loadRows(selected)}
            disabled={!selected || loading}
            style={{ marginLeft: "auto" }}
          >
            <IconRefresh size={16} />
          </button>
        </div>
        {rows && (
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center", marginTop: 14 }}>
            <div style={{ position: "relative", flex: "1 1 220px", maxWidth: 320 }}>
              <IconSearch
                size={15}
                style={{ position: "absolute", left: 11, top: 10, color: "var(--ink-faint)" }}
              />
              <input
                ref={searchRef}
                type="text"
                placeholder="Cari di semua kolom… (tekan /)"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                style={{ paddingLeft: 32 }}
                aria-label="Cari data"
              />
            </div>
            <span className="chip" style={{ marginLeft: "auto" }}>
              {filtered.length} dari {rows.length} baris
            </span>
          </div>
        )}
      </div>

      {/* ----- ringkasan transaksi ----- */}
      {summary && (
        <section className="sum-strip" style={{ marginBottom: 14 }}>
          <div className="sum-item">
            <span className="k">Baris tampil</span>
            <b className="v num">{formatNumber(summary.count)}</b>
            <span className="n">dari {rows!.length} baris total</span>
          </div>
          {summary.total !== null && (
            <div className="sum-item accent">
              <span className="k">Total nilai</span>
              <b className="v num">{fmtValue(summary.total)}</b>
              <span className="n">kolom {info.valueKey}</span>
            </div>
          )}
          {summary.avg !== null && (
            <div className="sum-item">
              <span className="k">Rata-rata</span>
              <b className="v num">{fmtValue(summary.avg)}</b>
              <span className="n">per transaksi</span>
            </div>
          )}
          {summary.range && (
            <div className="sum-item">
              <span className="k">Rentang tanggal</span>
              <b className="v">
                {formatDate(summary.range[0])} – {formatDate(summary.range[1])}
              </b>
              <span className="n">kolom {info.dateKey}</span>
            </div>
          )}
        </section>
      )}

      {!selected ? (
        <EmptyState title="Pilih project dulu">
          Pilih project di atas lalu klik <b>Tampilkan</b> untuk melihat detail transaksinya.
        </EmptyState>
      ) : loading ? (
        <LoadingGhost />
      ) : !rows || rows.length === 0 ? (
        <EmptyState title="Belum ada transaksi">
          Jalankan query di Drivebase lalu klik <b>Kirim</b> — transaksi akan muncul di sini
          dan bisa langsung di-export.
        </EmptyState>
      ) : (
        <section className="table-card">
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  {info.columns.map((c) => (
                    <th
                      key={c}
                      style={numericCols.has(c) ? { textAlign: "right" } : undefined}
                      aria-sort={
                        sort?.col === c
                          ? sort.dir === "asc"
                            ? "ascending"
                            : "descending"
                          : undefined
                      }
                    >
                      <button
                        className={sort?.col === c ? "th-sort sorted" : "th-sort"}
                        onClick={() => toggleSort(c)}
                        title="Klik untuk sortir"
                      >
                        {c}
                        <span className="sort-ind">{sortInd(c) || "↕"}</span>
                      </button>
                    </th>
                  ))}
                  <th>
                    <button
                      className={sort?.col === RECEIVED_KEY ? "th-sort sorted" : "th-sort"}
                      onClick={() => toggleSort(RECEIVED_KEY)}
                      title="Klik untuk sortir"
                    >
                      Diterima
                      <span className="sort-ind">{sortInd(RECEIVED_KEY) || "↕"}</span>
                    </button>
                  </th>
                  {isAdmin && <th aria-label="aksi" />}
                </tr>
              </thead>
              <tbody>
                {pageRows.map((row) => (
                  <tr key={row.id} className="row-click" onClick={() => setDetailRow(row)}>
                    {info.columns.map((c) => (
                      <td
                        key={c}
                        title={String(row.payload[c] ?? "")}
                        style={numericCols.has(c) ? { textAlign: "right" } : undefined}
                      >
                        {statusCols.has(c) ? (
                          <StatusChip value={String(row.payload[c] ?? "")} />
                        ) : (
                          formatCell(row.payload[c])
                        )}
                      </td>
                    ))}
                    <td className="muted" title={row.createdAt}>
                      {formatDateTime(row.createdAt)}
                    </td>
                    {isAdmin && (
                      <td>
                        <button
                          className="row-del"
                          title="Hapus baris ini dari SalesDeck"
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmRow(row);
                          }}
                          disabled={busyId !== null}
                        >
                          {busyId === row.id ? "…" : <IconTrash size={15} />}
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
                {pageRows.length === 0 && (
                  <tr>
                    <td colSpan={info.columns.length + 2} style={{ textAlign: "center", padding: "30px 0" }}>
                      Tidak ada baris yang cocok dengan filter / pencarian.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="table-foot">
            <span className="num">
              Halaman {safePage} dari {pageCount} · {sorted.length} baris
            </span>
            <div className="pager">
              <select
                value={perPage}
                onChange={(e) => {
                  setPerPage(Number(e.target.value));
                  setPage(1);
                }}
                style={{ width: "auto", padding: "4px 28px 4px 10px", fontSize: 13 }}
                aria-label="Baris per halaman"
              >
                {PAGE_SIZES.map((s) => (
                  <option key={s} value={s}>{s} / halaman</option>
                ))}
              </select>
              <button onClick={() => setPage(1)} disabled={safePage === 1}>«</button>
              <button onClick={() => setPage(safePage - 1)} disabled={safePage === 1}>‹</button>
              <span className="num" style={{ padding: "0 4px" }}>{safePage}</span>
              <button onClick={() => setPage(safePage + 1)} disabled={safePage >= pageCount}>›</button>
              <button onClick={() => setPage(pageCount)} disabled={safePage >= pageCount}>»</button>
            </div>
          </div>
        </section>
      )}

      {confirmRow && (
        <ConfirmDialog
          title="Hapus baris ini?"
          body={
            <>
              Baris akan dihapus dari SalesDeck saja — data asli di Drivebase tidak
              tersentuh, dan kirim ulang akan memulihkannya.
            </>
          }
          busy={busyId === confirmRow.id}
          onConfirm={() => handleDeleteRow(confirmRow)}
          onClose={() => busyId !== confirmRow.id && setConfirmRow(null)}
        />
      )}

      {/* ----- detail dialog ----- */}
      {detailRow && (
        <div className="overlay" onClick={() => setDetailRow(null)} role="presentation">
          <div
            className="dialog"
            onClick={(e) => e.stopPropagation()}
            style={{ width: "min(600px, 100%)" }}
          >
            <div className="card-head" style={{ marginBottom: 14 }}>
              <div>
                <h2>Detail transaksi</h2>
                <span className="sub">diterima {formatDateTime(detailRow.createdAt)}</span>
              </div>
              <button
                className="iconbtn"
                onClick={() => setDetailRow(null)}
                aria-label="Tutup"
              >
                <IconX size={16} />
              </button>
            </div>
            <div className="table-scroll" style={{ maxHeight: 380, border: "1px solid var(--line)", borderRadius: 10 }}>
              <table>
                <tbody>
                  {info.columns.map((c) => (
                    <tr key={c}>
                      <td className="muted" style={{ whiteSpace: "nowrap", width: "34%" }}>
                        {c}
                      </td>
                      <td>{formatCell(detailRow.payload[c])}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="dialog-actions">
              <button className="btn btn-ghost" onClick={() => copyJson(detailRow)}>
                <IconCopy size={15} /> Salin JSON
              </button>
              <button className="btn btn-primary" onClick={() => setDetailRow(null)}>
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && node}
    </>
  );
}
