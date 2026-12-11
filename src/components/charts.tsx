"use client";

import { formatCompact } from "@/lib/format";

export interface Point {
  label: string;
  value: number;
}

const W = 640;
const H = 230;
const PAD_T = 14;
const PAD_B = 26;
const PAD_X = 6;

/**
 * Minimal area+line trend, hand-rolled SVG — no chart library. Gridlines
 * and tick labels are the only chrome; the shape itself is the message.
 */
export function TrendChart({
  points,
  currency,
}: {
  points: Point[];
  currency: boolean;
}) {
  if (points.length === 0) return null;

  const values = points.map((p) => p.value);
  const max = Math.max(...values);
  const min = Math.min(...values, 0);
  const span = max - min || 1;
  const n = points.length;

  const x = (i: number) => PAD_X + (i * (W - PAD_X * 2)) / Math.max(1, n - 1);
  const y = (v: number) => PAD_T + (1 - (v - min) / span) * (H - PAD_T - PAD_B);

  const line = points
    .map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`)
    .join(" ");
  const area = `${line} L${x(n - 1).toFixed(1)},${(H - PAD_B).toFixed(1)} L${x(0).toFixed(
    1,
  )},${(H - PAD_B).toFixed(1)} Z`;

  const fmt = (v: number) => (currency ? formatCompact(v) : formatCompact(v));

  // Gridlines at 3 levels between min and max.
  const gridLevels = [1 / 3, 2 / 3, 1].map((f) => min + f * span);
  // X labels: up to 5 evenly spaced indices.
  const step = Math.max(1, Math.ceil(n / 5));
  const labelIdx = points
    .map((_, i) => i)
    .filter((i) => i % step === 0 || i === n - 1);

  return (
    <svg
      className="trend"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label="Grafik total penjualan per hari"
    >
      <g className="trend-grid">
        {gridLevels.map((v, i) => (
          <line key={i} x1={PAD_X} x2={W - PAD_X} y1={y(v)} y2={y(v)} />
        ))}
      </g>
      {gridLevels.map((v, i) => (
        <text
          key={i}
          className="trend-tick"
          x={PAD_X + 2}
          y={y(v) - 4}
        >
          {fmt(v)}
        </text>
      ))}
      {n === 1 ? (
        <circle className="trend-dot" cx={x(0)} cy={y(values[0])} r={5} />
      ) : (
        <>
          <path className="trend-area" d={area} />
          <path className="trend-line" d={line} />
        </>
      )}
      {labelIdx.map((i) => (
        <text
          key={i}
          className="trend-tick"
          x={x(i)}
          y={H - 8}
          textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"}
        >
          {points[i].label}
        </text>
      ))}
    </svg>
  );
}

/** Horizontal bars with a hairline track — flat, quiet, readable. */
export function CategoryBars({
  items,
  currency,
}: {
  items: Point[];
  currency: boolean;
}) {
  if (items.length === 0) return null;
  const max = Math.max(...items.map((i) => i.value), 1);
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
          <span className="bar-value num">
            {currency ? formatCompact(it.value) : formatCompact(it.value)}
          </span>
        </li>
      ))}
    </ul>
  );
}
