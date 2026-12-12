"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Banner, ConfirmDialog, EmptyState, LoadingGhost, useToast } from "./ui";
import { IconDownload, IconRefresh, IconSearch, IconTrash } from "./icons";
import { exportCsv, exportXlsx } from "@/lib/export";
import {
  analyzeRows,
  formatCell,
  formatDateTime,
  monthLabel,
  monthOfRow,
  monthsOfRows,
  toNumber,
} from "@/lib/format";
import type { SalesProject, SalesRow } from "@/lib/types";

const PAGE_SIZES = [25, 50, 100];

const DONE_WORDS = ["lunas", "paid", "selesai", "done", "complete", "sukses", "berhasil"];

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

  const pageCount = Math.max(1, Math.ceil(filtered.length / perPage));
  const safePage = Math.min(page, pageCount);
  const pageRows = filtered.slice((safePage - 1) * perPage, safePage * perPage);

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

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Detail Transaksi</h1>
          <p className="sub">
            Semua transaksi penjualan yang diterima SalesDeck, lengkap dengan pencarian,
            filter bulan, dan export ke Excel/CSV.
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
                type="text"
                placeholder="Cari di semua kolom…"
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
                    >
                      {c}
                    </th>
                  ))}
                  <th>Diterima</th>
                  {isAdmin && <th aria-label="aksi" />}
                </tr>
              </thead>
              <tbody>
                {pageRows.map((row) => (
                  <tr key={row.id}>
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
                          onClick={() => setConfirmRow(row)}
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
              Halaman {safePage} dari {pageCount} · {filtered.length} baris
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

      {toast && node}
    </>
  );
}
