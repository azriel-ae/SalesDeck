"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import AddProjectDialog from "./AddProjectDialog";
import { Banner, ConfirmDialog, EmptyState, LoadingGhost, Stat, useToast } from "./ui";
import { IconCopy, IconFolder, IconPlus, IconReceipt, IconRefresh, IconSend, IconTrash } from "./icons";
import { formatDate, formatDateTime, formatNumber } from "@/lib/format";
import type { SalesProject } from "@/lib/types";

export default function ProjectView({ role }: { role: "admin" | "staff" }) {
  const { toast, show, node } = useToast();
  const [projects, setProjects] = useState<SalesProject[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [confirmDel, setConfirmDel] = useState<SalesProject | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);

  const isAdmin = role === "admin";

  const load = useCallback(async () => {
    setLoading(true);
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
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const totals = useMemo(() => {
    const list = projects ?? [];
    return {
      count: list.length,
      rows: list.reduce((a, p) => a + p.dataCount, 0),
      deleted: list.reduce((a, p) => a + p.deletedCount, 0),
    };
  }, [projects]);

  async function copyId(id: string) {
    try {
      await navigator.clipboard.writeText(id);
      setCopied(id);
      setTimeout(() => setCopied(null), 1600);
    } catch {
      show("Tidak bisa menyalin di browser ini", true);
    }
  }

  async function handleDeleteAll() {
    if (!confirmDel) return;
    setDeleting(true);
    try {
      const res = await fetch(
        `/api/sales?project=${encodeURIComponent(confirmDel.idProject)}`,
        { method: "DELETE" },
      );
      const body = (await res.json().catch(() => null)) as
        | { deleted?: number; error?: string }
        | null;
      if (!res.ok) {
        setBanner(body?.error ?? "Gagal menghapus data");
        return;
      }
      show(
        `${body?.deleted ?? 0} baris project “${confirmDel.idProject}” dihapus — kirim ulang dari Drivebase untuk memulihkan`,
      );
      setConfirmDel(null);
      await load();
    } catch {
      setBanner("Koneksi bermasalah — coba lagi");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Project</h1>
          <p className="sub">
            Semua project yang terdaftar di Drivebase dan berhak mengirim data ke SalesDeck.
          </p>
        </div>
        <div className="actions">
          {isAdmin && (
            <button className="btn btn-primary" onClick={() => setDialogOpen(true)}>
              <IconPlus size={16} /> Tambah project
            </button>
          )}
          <button className="iconbtn" title="Muat ulang" onClick={load} disabled={loading}>
            <IconRefresh size={16} />
          </button>
        </div>
      </div>

      {banner && <Banner>{banner}</Banner>}

      {projects === null ? (
        <LoadingGhost label="Memuat project…" />
      ) : (
        <>
          <section className="stat-grid">
            <Stat k="Project terdaftar" icon={<IconFolder size={15} />} value={formatNumber(totals.count)} note="id_project aktif" />
            <Stat k="Baris aktif" accent icon={<IconReceipt size={15} />} value={formatNumber(totals.rows)} note="data penjualan terkirim" />
            <Stat k="Baris terhapus" icon={<IconTrash size={15} />} value={formatNumber(totals.deleted)} note="bisa dipulihkan dengan kirim ulang" />
            <Stat k="Mode kirim" icon={<IconSend size={15} />} value="Drivebase → SalesDeck" small note="satu arah, SalesDeck hanya menerima" />
          </section>

          {projects.length === 0 ? (
            <EmptyState title="Belum ada project">
              Klik <b>Tambah project</b> dan tulis id_project secara manual — harus sama
              dengan literal di SQL command di Drivebase (mis.{" "}
              <code>&apos;coratcoret&apos; AS id_project</code>).
            </EmptyState>
          ) : (
            <div className="proj-grid">
              {projects.map((p) => (
                <article key={p.idProject} className="proj-card">
                  <div className="row1">
                    <div>
                      <h3>{p.name || p.idProject}</h3>
                      <div className="pid">
                        {p.idProject}
                        <button
                          className="copybtn"
                          title="Salin id_project"
                          onClick={() => copyId(p.idProject)}
                        >
                          {copied === p.idProject ? (
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--accent-deep)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m4.5 12.5 5 5 10-11" /></svg>
                          ) : (
                            <IconCopy size={14} />
                          )}
                        </button>
                      </div>
                    </div>
                    <span className={`chip ${p.registered ? "accent" : "warn"}`}>
                      {p.registered ? "terdaftar" : "belum"}
                    </span>
                  </div>

                  <div className="proj-meta">
                    <div>
                      <div className="m">Baris</div>
                      <div className="w">{formatNumber(p.dataCount)}</div>
                    </div>
                    <div>
                      <div className="m">Terhapus</div>
                      <div className="w">{formatNumber(p.deletedCount)}</div>
                    </div>
                    <div>
                      <div className="m">Terakhir</div>
                      <div className="w" style={{ fontSize: 12.5 }}>
                        {p.lastDataAt ? formatDateTime(p.lastDataAt) : "—"}
                      </div>
                    </div>
                  </div>

                  <div className="acts">
                    <Link
                      href={`/?project=${encodeURIComponent(p.idProject)}`}
                      className="btn btn-primary btn-small"
                    >
                      Lihat data
                    </Link>
                    <Link
                      href={`/transaksi?project=${encodeURIComponent(p.idProject)}`}
                      className="btn btn-ghost btn-small"
                    >
                      Transaksi
                    </Link>
                    {isAdmin && (
                      <button
                        className="btn btn-danger btn-small"
                        onClick={() => setConfirmDel(p)}
                        disabled={p.dataCount === 0}
                        title="Hapus semua baris project ini dari SalesDeck"
                      >
                        <IconTrash size={14} /> Hapus semua
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}

      {dialogOpen && (
        <AddProjectDialog
          onClose={() => setDialogOpen(false)}
          onCreated={(id) => {
            setDialogOpen(false);
            show(`Project “${id}” terdaftar — kirim datanya dari Drivebase, lalu buka di Dashboard`);
            load();
          }}
        />
      )}

      {confirmDel && (
        <ConfirmDialog
          title={`Hapus semua data “${confirmDel.idProject}”?`}
          body={
            <>
              {formatNumber(confirmDel.dataCount)} baris akan dihapus dari SalesDeck saja.
              Data asli di Drivebase tetap aman — kirim ulang untuk memulihkan.
              {confirmDel.lastDataAt && <> Terakhir dikirim: {formatDate(confirmDel.lastDataAt)}.</>}
            </>
          }
          busy={deleting}
          onConfirm={handleDeleteAll}
          onClose={() => !deleting && setConfirmDel(null)}
        />
      )}

      {node}
    </>
  );
}
