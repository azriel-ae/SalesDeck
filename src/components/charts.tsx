"use client";

import { useRef, useState } from "react";
import { formatCompact, formatNumber, formatRupiah } from "@/lib/format";

export interface Point {
  label: string;
  value: number;
}

export type ChartMode = "line" | "area" | "bar";

const W = 640;
const H = 252;
const PAD = { t: 16, r: 14, b: 30, l: 52 };

/** The one trend chart, in three shapes the user can switch between:
 *  garis (line), garis isi (area) and batang (bar). */
export function SalesChart({
  points,
  currency,
  mode,
}: {
  points: Point[];
  currency: boolean;
  mode: ChartMode;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  if (points.length === 0) return null;

  const n = points.length;
  const values = points.map((p) => p.value);
  const max = Math.max(...values);
  const min = Math.min(...values, 0);
  const span = max - min || 1;
  const plotW = W - PAD.l - PAD.r;
  const plotH = H - PAD.t - PAD.b;

  const x = (i: number) =>
    PAD.l + (n === 1 ? plotW / 2 : (i * plotW) / (n - 1));
  const y = (v: number) => PAD.t + (1 - (v - min) / span) * plotH;

  const line = points
    .map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`)
    .join(" ");
  const area = `${line} L${x(n - 1).toFixed(1)},${(PAD.t + plotH).toFixed(1)} L${x(0).toFixed(1)},${(PAD.t + plotH).toFixed(1)} Z`;

  const fmt = (v: number) => (currency ? `Rp ${formatCompact(v)}` : formatCompact(v));
  const fmtFull = (v: number) => (currency ? formatRupiah(v) : formatNumber(v));

  // y gridlines: 4 levels, labels on the left.
  const levels = [0, 1 / 3, 2 / 3, 1].map((f) => min + f * span);
  // x labels: up to 6 evenly spaced, always first & last.
  const step = Math.max(1, Math.ceil((n - 1) / 5));
  const labelIdx = [...new Set<number>([
    0,
    n - 1,
    ...points.map((_, i) => i).filter((i) => i % step === 0),
  ])].sort((a, b) => a - b);

  const barW = Math.min(26, (plotW / n) * 0.62);

  function onMove(e: React.MouseEvent<SVGSVGElement>) {
    if (!svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const ratio = (e.clientX - rect.left) / rect.width; // 0..1 of full svg width
    const svgX = ratio * W;
    const clamped = Math.min(Math.max(svgX, PAD.l), PAD.l + plotW);
    const ratioPlot = (clamped - PAD.l) / (plotW || 1);
    const idx = Math.round(ratioPlot * (n - 1));
    setHover(Math.min(Math.max(idx, 0), n - 1));
  }

  const hp = hover !== null ? points[hover] : null;

  return (
    <div className="chart-box">
      <svg
        ref={svgRef}
        className="trend"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Grafik penjualan"
        onMouseMove={onMove}
        onMouseLeave={() => setHover(null)}
      >
        <defs>
          <linearGradient id="sdAreaFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#16855c" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#16855c" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {levels.map((v, i) => (
          <g key={i}>
            <line className="trend-grid" x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} />
            <text className="trend-axis" x={PAD.l - 8} y={y(v) + 3.5} textAnchor="end">
              {fmt(v)}
            </text>
          </g>
        ))}

        {labelIdx.map((i) => (
          <text
            key={i}
            className="trend-axis"
            x={x(i)}
            y={H - 9}
            textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"}
          >
            {shortLabel(points[i].label)}
          </text>
        ))}

        {mode === "bar" ? (
          points.map((p, i) => (
            <rect
              key={i}
              className="trend-bar"
              x={x(i) - barW / 2}
              y={y(p.value)}
              width={barW}
              height={PAD.t + plotH - y(p.value)}
              rx={Math.min(4, barW / 2)}
              opacity={hover === null || hover === i ? 1 : 0.35}
            />
          ))
        ) : (
          <>
            {mode === "area" && <path className="trend-area" d={area} />}
            <path className="trend-line" d={line} />
            {points.map((p, i) => (
              <circle
                key={i}
                className="trend-dot"
                cx={x(i)}
                cy={y(p.value)}
                r={hover === i ? 5 : n > 40 ? 0 : 3.5}
              />
            ))}
          </>
        )}

        {hover !== null && (
          <line
            x1={x(hover)}
            x2={x(hover)}
            y1={PAD.t}
            y2={PAD.t + plotH}
            stroke="var(--ink-faint)"
            strokeWidth="1"
            strokeDasharray="3 3"
          />
        )}
      </svg>

      {hp && (
        <div
          className="chart-tip"
          style={{
            left: `${(x(hover!) / W) * 100}%`,
            top: `${(y(hp.value) / H) * 100}%`,
          }}
        >
          <b>{hp.label}</b>
          <span className="v">{fmtFull(hp.value)}</span>
        </div>
      )}
    </div>
  );
}

/** "2026-11-28" → "28 Nov" for x axis labels. */
function shortLabel(label: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(label);
  if (!m) return label.length > 10 ? label.slice(0, 10) : label;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12);
  return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short" }).format(d);
}

/** Horizontal category bars — hairline track, quiet and readable. */
export function CategoryBars({
  items,
  currency,
}: {
  items: Point[];
  currency: boolean;
}) {
  if (items.length === 0) return null;
  const max = Math.max(...items.map((i) => i.value), 1);
  const fmt = (v: number) => (currency ? `Rp ${formatCompact(v)}` : formatCompact(v));
  return (
    <ul className="bars">
      {items.map((it) => (
        <li key={it.label}>
          <span className="bar-label" title={it.label}>
            {it.label}
          </span>
          <span className="bar-track">
            <span
              className="bar-fill"
              style={{ width: `${Math.max(2, (it.value / max) * 100)}%` }}
            />
          </span>
          <span className="bar-value num">{fmt(it.value)}</span>
        </li>
      ))}
    </ul>
  );
}
