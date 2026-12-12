"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Banner, EmptyState, LoadingGhost, useToast } from "./ui";
import { IconArrowDown, IconArrowUp, IconFlag, IconRefresh, IconTarget, IconTrophy } from "./icons";
import {
  analyzeRows,
  formatCompact,
  formatNumber,
  formatRupiah,
  monthLabel,
  monthOf,
  monthOfRow,
  monthsOfRows,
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

/* Gauge ring — lingkaran pencapaian bulan berjalan. */
const RING_R = 52;
const RING_C = 2 * Math.PI * RING_R;

const shortMonth = new Intl.DateTimeFormat("id-ID", { month: "short", year: "2-digit" });
function shortMonthLabel(month: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(month);
  if (!m) return month;
  return shortMonth.format(new Date(Number(m[1]), Number(m[2]) - 1, 1, 12));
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

  // ---- Ringkasan untuk hero & mini stats ----------------------------------
  const achieved = months
    .map((m) => {
      const t = targets[m];
      const a = actualByMonth.get(m)?.total ?? 0;
      return t ? Math.min(a / t, 1) : null;
    })
    .filter((v): v is number => v !== null);
  const avgAchievement = achieved.length ? achieved.reduce((s, v) => s + v, 0) / achieved.length : null;
  const onTrack = achieved.filter((v) => v >= 1).length;

  // ---- Hero: bulan berjalan ------------------------------------------------
  const nowTarget = targets[thisMonth] ?? 0;
  const nowActual = actualByMonth.get(thisMonth)?.total ?? 0;
  const nowCount = actualByMonth.get(thisMonth)?.count ?? 0;
  const nowPct = nowTarget ? nowActual / nowTarget : 0;
  const nowGap = nowTarget ? nowActual - nowTarget : 0;

  const daysInMonth = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate();
  const dayOfMonth = new Date().getDate();
  const daysLeft = Math.max(0, daysInMonth - dayOfMonth);
  const paceNeeded = nowTarget && daysLeft > 0 ? Math.max(0, (nowTarget - nowActual) / daysLeft) : null;
  const projection =
    nowActual > 0 && dayOfMonth > 0 ? (nowActual / dayOfMonth) * daysInMonth : null;

  // tren bulan berjalan vs bulan lalu
  const [prevY, prevM] = thisMonth.split("-").map(Number);
  const prevKey = monthOf(new Date(prevY, prevM - 2, 1, 12));
  const prevActual = actualByMonth.get(prevKey)?.total ?? 0;
  const trend = prevActual > 0 ? (nowActual - prevActual) / prevActual : null;

  // ---- Chart: realisasi vs target, 12 bulan terakhir ----------------------
  const chartMonths = useMemo(
    () => [...months].reverse().slice(-12),
    [months],
  );
  const chartMax = Math.max(
    1,
    ...chartMonths.map((m) => Math.max(actualByMonth.get(m)?.total ?? 0, targets[m] ?? 0)),
  );
  const CW = 660;
  const CH = 210;
  const CPAD = { t: 14, r: 10, b: 26, l: 48 };
  const plotW = CW - CPAD.l - CPAD.r;
  const plotH = CH - CPAD.t - CPAD.b;
  const colW = plotW / Math.max(1, chartMonths.length);
  const barW = Math.min(20, colW * 0.26);
  const cy = (v: number) => CPAD.t + (1 - v / chartMax) * plotH;
  const levels = [0, 0.5, 1].map((f) => f * chartMax);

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
          Buka halaman <Link href="/project"><b>Project</b></Link> untuk menambah project baru.
        </EmptyState>
      ) : !activeProject ? (
        <EmptyState title="Pilih project dulu">
          Pilih project di atas, lalu klik <b>Pantau target</b> untuk memasang target bulanan.
        </EmptyState>
      ) : loadingRows ? (
        <LoadingGhost />
      ) : (
        <>
          {/* ================= HERO: bulan berjalan ================= */}
          <section className="tg-hero">
            <div className="tg-gauge-card">
              <div className="tg-gauge-left">
                <span className="tg-k">
                  <IconTarget size={14} /> Bulan berjalan
                </span>
                <div className="tg-ring-wrap">
                  <svg viewBox="0 0 124 124" className="tg-ring" role="img"
                    aria-label={`Pencapaian bulan ${monthLabel(thisMonth)}`}>
                    <defs>
                      <linearGradient id="tgRingGrad" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#62d29a" />
                        <stop offset="100%" stopColor="#4fc08d" />
                      </linearGradient>
                    </defs>
                    <circle cx="62" cy="62" r={RING_R} className="tg-ring-bg" />
                    <circle
                      cx="62"
                      cy="62"
                      r={RING_R}
                      className="tg-ring-fill"
                      strokeDasharray={`${RING_C * Math.min(nowPct, 1)} ${RING_C}`}
                      transform="rotate(-90 62 62)"
                    />
                    <text x="62" y="60" className="tg-ring-pct">
                      {nowTarget ? `${Math.round(nowPct * 100)}%` : "—"}
                    </text>
                    <text x="62" y="76" className="tg-ring-sub">tercapai</text>
                  </svg>
                </div>
                <div className="tg-gauge-body">
                  <div className="tg-gauge-v num">
                    {nowActual > 0 ? fmtValue(nowActual) : "—"}
                  </div>
                  <div className="tg-gauge-n">
                    {nowTarget
                      ? `dari target ${fmtValue(nowTarget)} · ${nowCount} transaksi`
                      : isAdmin
                        ? "belum ada target — pasang di daftar bulan di bawah"
                        : "belum ada target bulan ini"}
                  </div>
                  <div className="tg-gauge-chips">
                    <span className={`tg-chip ${nowTarget ? (nowGap >= 0 ? "ok" : "warn") : ""}`}>
                      {nowTarget
                        ? nowGap >= 0
                          ? ` surplus ${fmtValue(nowGap)}`
                          : ` kurang ${fmtValue(-nowGap)}`
                        : "tanpa target"}
                    </span>
                    {trend !== null && (
                      <span className={`tg-chip ${trend >= 0 ? "ok" : "warn"}`}>
                        {trend >= 0 ? "▲ naik" : "▼ turun"} {Math.abs(Math.round(trend * 100))}% vs bulan lalu
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <div className="tg-gauge-right">
                {nowTarget && daysLeft > 0 && paceNeeded && paceNeeded > 0 ? (
                  <div className="tg-pace">
                    <span className="k">Pace menuju target</span>
                    <span className="v num">{fmtValue(paceNeeded)}</span>
                    <span className="n">per hari, sisa {daysLeft} hari</span>
                  </div>
                ) : nowTarget && (paceNeeded === null || paceNeeded === 0) ? (
                  <div className="tg-pace done">
                    <IconTrophy size={18} />
                    <span className="v">Target bulan ini aman 🎉</span>
                    <span className="n">realisasi sudah menyentuh target</span>
                  </div>
                ) : null}
                {projection !== null && (
                  <div className="tg-pace">
                    <span className="k">Proyeksi akhir bulan</span>
                    <span className="v num">{fmtValue(projection)}</span>
                    <span className="n">
                      {nowTarget && projection >= nowTarget ? "di atas target 🔥" : "dari ritme bulan ini"}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="tg-minis">
              <div className="tg-mini">
                <span className="k">Rata-rata pencapaian</span>
                <span className="v">
                  {avgAchievement !== null ? `${Math.round(avgAchievement * 100)}%` : "—"}
                </span>
                <span className="n">dari {achieved.length} bulan ber-target</span>
              </div>
              <div className="tg-mini">
                <span className="k">Bulan tercapai</span>
                <span className="v">{onTrack} / {achieved.length}</span>
                <span className="n">target 100%+</span>
              </div>
              <div className="tg-mini">
                <span className="k">Bulan dipantau</span>
                <span className="v" style={{ fontSize: 17 }}>{monthLabel(thisMonth)}</span>
                <span className="n">hari ke-{dayOfMonth} dari {daysInMonth}</span>
              </div>
            </div>
          </section>

          {/* ================= CHART: realisasi vs target ================= */}
          {months.length > 0 && (
            <section className="card tg-chart-card">
              <div className="tg-chart-head">
                <b>Realisasi vs Target</b>
                <div className="tg-legend">
                  <span><i className="sw a" /> Realisasi</span>
                  <span><i className="sw t" /> Target</span>
                </div>
              </div>
              <svg viewBox={`0 0 ${CW} ${CH}`} className="tg-chart" role="img"
                aria-label="Grafik realisasi vs target per bulan">
                {levels.map((v, i) => (
                  <g key={i}>
                    <line className="tg-grid" x1={CPAD.l} x2={CW - CPAD.r} y1={cy(v)} y2={cy(v)} />
                    <text className="tg-axis" x={CPAD.l - 7} y={cy(v) + 3.5} textAnchor="end">
                      {info.valueIsCurrency ? `Rp ${formatCompact(v)}` : formatCompact(v)}
                    </text>
                  </g>
                ))}
                {chartMonths.map((m, i) => {
                  const t = targets[m] ?? 0;
                  const a = actualByMonth.get(m)?.total ?? 0;
                  const cx0 = CPAD.l + colW * i + colW / 2;
                  const isNow = m === thisMonth;
                  return (
                    <g key={m}>
                      {t > 0 && (
                        <rect
                          className="tg-bar-target"
                          x={cx0 - barW / 2 - 1}
                          y={cy(t)}
                          width={barW}
                          height={Math.max(2, plotH - (cy(t) - CPAD.t))}
                          rx="2.5"
                        />
                      )}
                      <rect
                        className={isNow ? "tg-bar-actual now" : "tg-bar-actual"}
                        x={cx0 - barW / 2 + 2}
                        y={cy(a)}
                        width={barW - 6}
                        height={a > 0 ? Math.max(2, plotH - (cy(a) - CPAD.t)) : 0}
                        rx="2.5"
                      />
                      {a > t && t > 0 && (
                        <rect
                          className="tg-bar-over"
                          x={cx0 - barW / 2 + 2}
                          y={cy(a)}
                          width={barW - 6}
                          height={Math.max(2, cy(t) - cy(a))}
                          rx="2.5"
                        />
                      )}
                      <text
                        className={isNow ? "tg-axis on" : "tg-axis"}
                        x={cx0}
                        y={CH - 8}
                        textAnchor="middle"
                      >
                        {shortMonthLabel(m)}
                      </text>
                    </g>
                  );
                })}
              </svg>
              {chartMonths.every((m) => !targets[m]) && (
                <p className="hint" style={{ margin: "4px 0 0" }}>
                  Belum ada target terpasang — batang target akan muncul begitu target diatur.
                </p>
              )}
            </section>
          )}

          {/* ================= DAFTAR BULAN ================= */}
          {months.length === 0 ? (
            <EmptyState title="Belum ada bulan untuk dipantau" />
          ) : (
            <section className="tg-rows">
              {months.map((m) => {
                const target = targets[m];
                const actual = actualByMonth.get(m)?.total ?? 0;
                const count = actualByMonth.get(m)?.count ?? 0;
                const pct = target ? Math.min(actual / target, 1) : 0;
                const over = target ? actual - target : 0;
                const isNow = m === thisMonth;
                const draftVal = draft[m] ?? (target ? String(target) : "");
                const prevKeyRow = (() => {
                  const [y, mm] = m.split("-").map(Number);
                  return monthOf(new Date(y, mm - 2, 1, 12));
                })();
                const prevVal = actualByMonth.get(prevKeyRow)?.total ?? 0;
                const delta = prevVal > 0 ? (actual - prevVal) / prevVal : null;
                return (
                  <div key={m} className={isNow ? "tg-row now" : "tg-row"}>
                    <div className="tg-row-m">
                      <b>{monthLabel(m)}</b>
                      <span className="tg-row-chips">
                        {isNow && <span className="tg-chip now-c">berjalan</span>}
                        {target ? (
                          over >= 0 ? (
                            <span className="tg-chip ok">
                              <IconTrophy size={12} /> tercapai +{fmtValue(over)}
                            </span>
                          ) : (
                            <span className="tg-chip warn">kurang {fmtValue(-over)}</span>
                          )
                        ) : (
                          <span className="tg-chip">belum ada target</span>
                        )}
                        {delta !== null && (
                          <span className={`tg-trend ${delta >= 0 ? "up" : "down"}`}>
                            {delta >= 0 ? <IconArrowUp size={12} /> : <IconArrowDown size={12} />}
                            {Math.abs(Math.round(delta * 100))}%
                          </span>
                        )}
                      </span>
                    </div>

                    <div className="tg-row-mid">
                      <div className="tg-bar" aria-hidden="true">
                        <span
                          className="tg-fill"
                          style={{ width: `${Math.max(target ? 3 : 0, pct * 100)}%` }}
                        />
                      </div>
                      <div className="tg-row-n num">
                        {actual > 0 ? fmtValue(actual) : "—"} realisasi
                        {target ? ` · target ${fmtValue(target)} · ${Math.round((actual / target) * 100)}%` : " · target belum diatur"}
                        {" · "}
                        {count} transaksi
                      </div>
                    </div>

                    <div className="tg-row-right">
                      {target ? (
                        <span className={pct >= 1 ? "tg-pct big hit" : "tg-pct big"}>
                          {Math.round((actual / target) * 100)}%
                        </span>
                      ) : (
                        <span className="tg-pct big dim">—</span>
                      )}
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
