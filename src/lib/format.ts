/**
 * Client-safe helpers for reading whatever shape the command's SQL
 * produced. Rows arrive as free-form JSONB payloads — the dashboard
 * detects a value column (what to sum), a date column (what to group by)
 * and a category column (what to break down) from the data itself.
 */

const ID_RE = /^id_?project$/i;

const VALUE_PRIORITY: RegExp[] = [
  /^grand_total$/,
  /^total_bayar$/,
  /^total(_penjualan|_bayar|_harga)?$/,
  /^nilai(_transaksi)?$/,
  /^omzet$/,
  /^penjualan$/,
  /^amount$/,
  /^jumlah$/,
];

const DATE_RE = /(tanggal|tgl|date|waktu|time|created|dibuat)/i;
const CATEGORY_RE = /(pelanggan|customer|produk|product|barang|item|kategori|category|status|metode|nama)/i;

/** Parses numbers written the Indonesian way (1.250.000 or 1.250.000,50). */
export function toNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "string") return null;
  const s = value.trim().replace(/^rp\s*/i, "").replace(/\s/g, "");
  if (!s) return null;
  if (/^-?\d+(\.\d+)?$/.test(s)) return parseFloat(s);
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) {
    return parseFloat(s.replace(/\./g, "").replace(",", "."));
  }
  if (/^-?\d+,\d+$/.test(s)) return parseFloat(s.replace(",", "."));
  return null;
}

export function toDate(value: unknown): Date | null {
  if (typeof value !== "string") return null;
  const s = value.trim();
  if (!s || !/\d/.test(s)) return null;
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return null;
  // Reject V8's wild guesses: "INV-202611" parses as year-202611.
  const y = d.getFullYear();
  if (y < 1900 || y > 2100) return null;
  return d;
}

export interface ColumnInfo {
  columns: string[];
  valueKey: string | null;
  dateKey: string | null;
  categoryKey: string | null;
  /** Whether the value column looks like money (format as Rupiah). */
  valueIsCurrency: boolean;
}

/**
 * Detects which payload columns mean what. A column counts as numeric
 * when at least half its non-empty values parse as numbers.
 */
export function analyzeRows(rows: Record<string, unknown>[]): ColumnInfo {
  const columns = [...new Set(rows.flatMap((r) => Object.keys(r)))].filter(
    (k) => !ID_RE.test(k),
  );

  const numericKeys = columns.filter((k) => {
    const vals = rows.map((r) => r[k]).filter((v) => v !== null && v !== undefined && v !== "");
    if (vals.length === 0) return false;
    const numeric = vals.filter((v) => toNumber(v) !== null).length;
    return numeric / vals.length >= 0.5;
  });

  let valueKey: string | null = null;
  for (const re of VALUE_PRIORITY) {
    const hit = numericKeys.find((k) => re.test(k.toLowerCase()));
    if (hit) {
      valueKey = hit;
      break;
    }
  }
  if (!valueKey && numericKeys.length > 0) valueKey = numericKeys[0];

  const dateKey =
    columns.find((k) => DATE_RE.test(k) && rows.some((r) => toDate(r[k]) !== null)) ?? null;

  const stringKeys = columns.filter(
    (k) =>
      k !== dateKey &&
      k !== valueKey &&
      rows.some((r) => typeof r[k] === "string" && (r[k] as string).length > 0),
  );
  const categoryKey = stringKeys.find((k) => CATEGORY_RE.test(k)) ?? stringKeys[0] ?? null;

  const valueIsCurrency = valueKey
    ? /total|harga|nilai|omzet|penjualan|bayar|amount/i.test(valueKey)
    : false;

  return { columns, valueKey, dateKey, categoryKey, valueIsCurrency };
}

export interface AggregatePoint {
  label: string;
  value: number;
}

/** Sums the value column per day (or counts rows when there is no value). */
export function aggregateByDay(
  rows: Record<string, unknown>[],
  dateKey: string | null,
  valueKey: string | null,
): AggregatePoint[] {
  if (!dateKey) return [];
  const map = new Map<string, number>();
  for (const r of rows) {
    const d = toDate(r[dateKey]);
    if (!d) continue;
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
      d.getDate(),
    ).padStart(2, "0")}`;
    const v = valueKey ? (toNumber(r[valueKey]) ?? 0) : 1;
    map.set(key, (map.get(key) ?? 0) + v);
  }
  return [...map.entries()]
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .map(([label, value]) => ({ label, value }));
}

/** Sums (or counts) per category, highest first. */
export function aggregateByCategory(
  rows: Record<string, unknown>[],
  categoryKey: string | null,
  valueKey: string | null,
): AggregatePoint[] {
  if (!categoryKey) return [];
  const map = new Map<string, number>();
  for (const r of rows) {
    const raw = r[categoryKey];
    const label =
      raw === null || raw === undefined || String(raw).trim() === ""
        ? "(kosong)"
        : String(raw).trim();
    const v = valueKey ? (toNumber(r[valueKey]) ?? 0) : 1;
    map.set(label, (map.get(label) ?? 0) + v);
  }
  return [...map.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([label, value]) => ({ label, value }));
}

export function sumOf(rows: Record<string, unknown>[], valueKey: string | null): number | null {
  if (!valueKey) return null;
  let total = 0;
  for (const r of rows) total += toNumber(r[valueKey]) ?? 0;
  return total;
}

const monthFmt = new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" });

/** "2026-11" → "November 2026". */
export function monthLabel(month: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(month);
  if (!m) return month;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, 1, 12);
  return monthFmt.format(d);
}

const monthKeyFmt = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "2-digit",
});

/** The "YYYY-MM" of a date (uses en-CA so the output is already sortable). */
export function monthOf(date: Date): string {
  return monthKeyFmt.format(date);
}

/** "2026-11" → "2026-10" — the key of the month before it. */
export function prevMonthKey(m: string): string {
  const mm = /^(\d{4})-(\d{2})$/.exec(m);
  if (!mm) return "";
  const d = new Date(Number(mm[1]), Number(mm[2]) - 2, 1, 12);
  return monthOf(d);
}

/** "YYYY-MM" of a row — payload date column first, received-at as fallback. */
export function monthOfRow(row: { payload?: Record<string, unknown>; createdAt: string }, dateKey: string | null): string {
  if (dateKey) {
    const d = toDate(row.payload?.[dateKey]);
    if (d) return monthOf(d);
  }
  const d = toDate(row.createdAt) ?? new Date(row.createdAt);
  return Number.isNaN(d.getTime()) ? "" : monthOf(d);
}

/** All distinct months in the rows, newest first. */
export function monthsOfRows(rows: { payload?: Record<string, unknown>; createdAt: string }[], dateKey: string | null): string[] {
  const set = new Set<string>();
  for (const row of rows) {
    const key = monthOfRow(row, dateKey);
    if (key) set.add(key);
  }
  return [...set].sort((a, b) => (a < b ? 1 : -1));
}

const rupiah = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });

export function formatRupiah(value: number): string {
  return `Rp ${rupiah.format(Math.round(value))}`;
}

export function formatNumber(value: number): string {
  return rupiah.format(value);
}

const compact = new Intl.NumberFormat("id-ID", {
  notation: "compact",
  maximumFractionDigits: 1,
});

/** Short axis labels: 1,2 jt / 850 rb — never full Rupiah strings. */
export function formatCompact(value: number): string {
  return compact.format(value);
}

const dateFmt = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

const dateTimeFmt = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

export function formatDate(value: string | Date): string {
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : dateFmt.format(d);
}

export function formatDateTime(value: string | Date): string {
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : dateTimeFmt.format(d);
}

/** Cell display: numbers get Indonesian grouping, dates a readable form. */
export function formatCell(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "number") return formatNumber(value);
  const s = String(value);
  if (!s) return "—";
  const num = toNumber(s);
  if (num !== null && s.trim().match(/^-?[\d.,]+$/)) return formatNumber(num);
  if (s.length >= 8 && toDate(s) !== null) return formatDateTime(s);
  return s;
}
