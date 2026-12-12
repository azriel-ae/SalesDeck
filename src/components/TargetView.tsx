"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Banner, EmptyState, LoadingGhost, useToast } from "./ui";
import { IconFlag, IconRefresh, IconTarget } from "./icons";
import {
  analyzeRows,
  formatNumber,
  formatRupiah,
  monthLabel,
  monthOf,
  monthOfRow,
  monthsOfRows,
  sumOf,
  toNumber,
} from "@/lib/format";
import type { SalesProject, SalesRow } from "@/lib/types";

/** Target disimpan lokal di browser (per project) — tidak menyentuh data asli. */
const STORAGE_PREFIX = "salesdeck-targets:";

function loadTargets(project: string): Record<string, number> {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + project);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, number>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export default function TargetView({
  role,
  initialProject,
}: {
  role: "admin" | "staff";
  initialProject: string;
}) {
  const { toast, show, node } = useToast();
  const isAdmin = role === "admin";

  const [projects, setProjects] = useState<SalesProject[]>([]);
  const [selected, setSelected] = useState(initialProject);
  const [projectsLoaded, setProjectsLoaded] = useState(false);
  const [loadingProjects, setLoadingProjects] = useState(false);

  const [rows, setRows] = useState<SalesRow[] | null>(null);
  const [activeProject, setActiveProject] = useState<string | null>(null);
  const [loadingRows, setLoadingRows] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  const [targets, setTargets] = useState<Record<string, number>>({});
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<string | null>(null);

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
      setTargets(loadTargets(project));
      setDraft({});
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

  // bulan yang ada datanya (baru → lama) + bulan berjalan
  const dataMonths = useMemo(
    () => (rows ? monthsOfRows(rows, info.dateKey) : []),
    [rows, info.dateKey],
  );

  const actualByMonth = useMemo(() => {
    const map = new Map<string, { total: number; count: number }>();
    if (!rows) return map;
    for (const r of rows) {
      const m = monthOfRow(r, info.dateKey);
      if (!m) continue;
      const v = info.valueKey ? (toNumber(r.payload[info.valueKey]) ?? 0) : 1;
      const cur = map.get(m) ?? { total: 0, count: 0 };
      cur.total += v;
      cur.count += 1;
      map.set(m, cur);
    }
    return map;
  }, [rows, info]);

  const thisMonth = monthOf(new Date());
  const months = useMemo(() => {
    const set = new Set(dataMonths);
    set.add(thisMonth);
    return [...set].sort((a, b) => (a < b ? 1 : -1));
  }, [dataMonths, thisMonth]);

  const fmtValue = (v: number) =>
    info.valueIsCurrency ? formatRupiah(v) : formatNumber(v);

  function saveMonth(month: string) {
    if (!activeProject) return;
    const raw = draft[month];
    if (raw === undefined) return;
    const parsed = toNumber(raw);
    if (parsed === null || parsed <= 0) {
      show("Target harus angka lebih dari 0", true);
      return;
    }
    setSaving(month);
    try {
      const next = { ...targets, [month]: parsed };
      localStorage.setItem(STORAGE_PREFIX + activeProject, JSON.stringify(next));
      setTargets(next);
      setDraft((d) => {
        const { [month]: _drop, ...rest } = d;
        void _drop;
        return rest;
      });
      show(`Target ${monthLabel(month)} disimpan: ${fmtValue(parsed)}`);
    } catch {
      show("Gagal menyimpan target di browser", true);
    } finally {
      setSaving(null);
    }
  }

  function removeMonth(month: string) {
    if (!activeProject) return;
    const next = { ...targets };
    delete next[month];
    try {
      localStorage.setItem(STORAGE_PREFIX + activeProject, JSON.stringify(next));
      setTargets(next);
      show(`Target ${monthLabel(month)} dihapus`);
    } catch {
      show("Gagal menyimpan perubahan", true);
    }
  }

  // pencapaian untuk kartu ringkasan
  const achieved = months
    .map((m) => {
      const t = targets[m];
      const a = actualByMonth.get(m)?.total ?? 0;
      return t ? Math.min(a / t, 1) : null;
    })
    .filter((v): v is number => v !== null);
  const avgAchievement = achieved.length ? achieved.reduce((s, v) => s + v, 0) / achieved.length : null;
  const onTrack = achieved.filter((v) => v >= 1).length;

  const showData = rows !== null;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Target Penjualan</h1>
          <p className="sub">
            Pasang target per bulan, pantau pencapaian dari data asli — target tersimpan di
            browser kamu, data Drivebase tidak tersentuh.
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
            <label className="lbl" htmlFor="tg-project">Project</label>
            <select
              id="tg-project"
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
            {loadingRows ? "Memuat…" : "Pantau target"}
          </button>
        </div>
      </div>

      {!projectsLoaded && loadingProjects ? (
        <LoadingGhost label="Memuat project…" />
      ) : projectsLoaded && projects.length === 0 ? (
        <EmptyState title="Belum ada project">
          Buka halaman <Link href="/proyek"><b>Proyek</b></Link> untuk menambah project baru.
        </EmptyState>
      ) : !activeProject ? (
        <EmptyState title="Pilih project dulu">
          Pilih project di atas, lalu klik <b>Pantau target</b> untuk memasang target bulanan.
        </EmptyState>
      ) : loadingRows ? (
        <LoadingGhost />
      ) : (
        <>
          {achieved.length > 0 && (
            <section className="sum-strip" style={{ marginBottom: 14 }}>
              <div className="sum-item accent">
                <span className="k">Rata-rata pencapaian</span>
                <span className="v">{Math.round(avgAchievement! * 100)}%</span>
                <span className="n">dari {achieved.length} bulan ber-target</span>
              </div>
              <div className="sum-item">
                <span className="k">Bulan tercapai</span>
                <span className="v">
                  {onTrack} / {achieved.length}
                </span>
                <span className="n">target 100%+</span>
              </div>
              <div className="sum-item">
                <span className="k">Bulan berjalan</span>
                <span className="v" style={{ fontSize: 17 }}>
                  {monthLabel(thisMonth)}
                </span>
                <span className="n">
                  {targets[thisMonth]
                    ? `target ${fmtValue(targets[thisMonth])}`
                    : "belum ada target"}
                </span>
              </div>
            </section>
          )}

          {months.length === 0 ? (
            <EmptyState title="Belum ada bulan untuk dipantau" />
          ) : (
            <section className="target-grid">
              {months.map((m) => {
                const target = targets[m];
                const actual = actualByMonth.get(m)?.total ?? 0;
                const count = actualByMonth.get(m)?.count ?? 0;
                const pct = target ? Math.min(actual / target, 1) : 0;
                const over = target ? actual - target : 0;
                const isNow = m === thisMonth;
                const draftVal = draft[m] ?? (target ? String(target) : "");
                return (
                  <div key={m} className={isNow ? "tg-card now" : "tg-card"}>
                    <div className="tg-top">
                      <div>
                        <b>{monthLabel(m)}</b>
                        {isNow && <span className="chip accent" style={{ marginLeft: 8 }}>berjalan</span>}
                      </div>
                      {target ? (
                        over >= 0 ? (
                          <span className="chip accent">tercapai +{fmtValue(over)}</span>
                        ) : (
                          <span className="chip warn">kurang {fmtValue(-over)}</span>
                        )
                      ) : (
                        <span className="chip">belum ada target</span>
                      )}
                    </div>

                    <div className="tg-nums">
                      <div>
                        <span className="k">Realisasi</span>
                        <span className="v num">{actual > 0 ? fmtValue(actual) : "—"}</span>
                        <span className="n">{count} transaksi</span>
                      </div>
                      <div>
                        <span className="k">Target</span>
                        <span className="v num">
                          {target ? fmtValue(target) : isAdmin ? "pasang di bawah" : "—"}
                        </span>
                        <span className="n">
                          {target
                            ? `${Math.round((actual / target) * 100)}% tercapai`
                            : isAdmin
                              ? "menunggu input admin"
                              : "admin saja yang mengatur"}
                        </span>
                      </div>
                    </div>

                    <div className="tg-track" aria-hidden="true">
                      <span className="tg-bar">
                        <span className="tg-fill" style={{ width: `${Math.max(target ? 2 : 0, pct * 100)}%` }} />
                      </span>
                      {target && <span className="tg-pct num">{Math.round((actual / target) * 100)}%</span>}
                    </div>

                    {isAdmin && (
                      <div className="tg-edit">
                        <input
                          type="text"
                          inputMode="numeric"
                          placeholder={target ? String(target) : "mis. 1000000"}
                          value={draftVal}
                          onChange={(e) => setDraft((d) => ({ ...d, [m]: e.target.value }))}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") saveMonth(m);
                          }}
                          aria-label={`Target ${monthLabel(m)}`}
                        />
                        <button
                          className="btn btn-primary btn-small"
                          onClick={() => saveMonth(m)}
                          disabled={saving === m || draft[m] === undefined || !draft[m]?.trim()}
                        >
                          {saving === m ? "…" : "Simpan"}
                        </button>
                        {target && (
                          <button
                            className="btn btn-danger btn-small"
                            title="Hapus target bulan ini"
                            onClick={() => removeMonth(m)}
                          >
                            Hapus
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </section>
          )}

          <p className="hint" style={{ marginTop: 16, display: "flex", gap: 8, alignItems: "center" }}>
            <IconFlag size={14} style={{ flex: "none" }} />
            {showData && info.valueKey
              ? `Realisasi dihitung dari kolom ${info.valueKey} pada data project ini.`
              : "Realisasi dihitung dari jumlah baris data — kolom nilai belum terdeteksi."}
            {" "}Target tersimpan di browser ini saja.
          </p>
        </>
      )}

      {node}
    </>
  );
}
