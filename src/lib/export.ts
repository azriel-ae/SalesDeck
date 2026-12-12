"use client";

/**
 * Client-side export of the transaction table — Excel (.xlsx) and CSV.
 * The file is assembled in the browser, so nothing extra ever leaves the
 * server. Excel numbers stay real numbers, dates are readable, and column
 * widths follow the content so the file opens neat and tidy.
 */

import * as XLSX from "xlsx";
import { formatDateTime, toNumber } from "./format";
import type { SalesRow } from "./types";

export interface ExportOptions {
  project: string;
  month?: string; // "" or "YYYY-MM"
  columns: string[];
  rows: SalesRow[];
  valueKey: string | null;
  currency: boolean;
}

const MAX_COL_WIDTH = 42;

function cellText(value: unknown): string {
  if (value === null || value === undefined || value === "") return "";
  return String(value);
}

function columnIsNumeric(rows: SalesRow[], key: string): boolean {
  const vals = rows.map((r) => r.payload[key]).filter((v) => v !== null && v !== undefined && v !== "");
  if (vals.length === 0) return false;
  const numeric = vals.filter((v) => toNumber(v) !== null).length;
  return numeric / vals.length >= 0.5;
}

function stamp(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

export function exportFilename(opts: ExportOptions, ext: "xlsx" | "csv"): string {
  const parts = ["salesdeck", opts.project.replace(/[^A-Za-z0-9._-]/g, "_")];
  if (opts.month) parts.push(opts.month);
  parts.push(stamp());
  return `${parts.join("_")}.${ext}`;
}

/** The matrix shared by both formats: header + one row per transaction. */
function buildMatrix(opts: ExportOptions): { header: string[]; body: (string | number)[][]; currencyCol: number } {
  const header = ["No", ...opts.columns, "Diterima di SalesDeck"];
  const valueIdx = opts.valueKey ? opts.columns.indexOf(opts.valueKey) : -1;
  const numeric = new Set<number>();
  opts.columns.forEach((c, i) => {
    if (i === valueIdx || columnIsNumeric(opts.rows, c)) numeric.add(i + 1);
  });

  const body = opts.rows.map((row, idx) => {
    const cells: (string | number)[] = [idx + 1];
    opts.columns.forEach((c, i) => {
      if (numeric.has(i + 1)) {
        cells.push(toNumber(row.payload[c]) ?? cellText(row.payload[c]));
      } else {
        cells.push(cellText(row.payload[c]));
      }
    });
    cells.push(formatDateTime(row.createdAt));
    return cells;
  });

  return { header, body, currencyCol: valueIdx + 1 };
}


/** Excel: real .xlsx with tidy column widths and an autofilter. */
export function exportXlsx(opts: ExportOptions): void {
  const { header, body, currencyCol } = buildMatrix(opts);
  const aoa: (string | number)[][] = [header, ...body];
  const ws = XLSX.utils.aoa_to_sheet(aoa);

  // Column widths follow the longest content.
  const widths = header.map((h) => Math.max(8, String(h).length + 2));
  for (const row of body) {
    row.forEach((cell, i) => {
      widths[i] = Math.min(MAX_COL_WIDTH, Math.max(widths[i], String(cell ?? "").length + 3));
    });
  }
  ws["!cols"] = widths.map((w) => ({ wch: w }));
  ws["!autofilter"] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: body.length, c: header.length - 1 } }) };

  // Rupiah display on the value column.
  if (opts.currency && currencyCol >= 0) {
    for (let r = 1; r <= body.length; r += 1) {
      const addr = XLSX.utils.encode_cell({ r, c: currencyCol });
      const cell = ws[addr];
      if (cell && cell.t === "n") cell.z = '#,##0';
    }
  }

  const wb = XLSX.utils.book_new();
  wb.Props = { Title: `Transaksi ${opts.project}`, Author: "SalesDeck" };
  XLSX.utils.book_append_sheet(wb, ws, "Transaksi");
  XLSX.writeFile(wb, exportFilename(opts, "xlsx"));
}

/** CSV tuned for Indonesian Excel: BOM + semicolon separator. */
export function exportCsv(opts: ExportOptions): void {
  const { header, body } = buildMatrix(opts);
  const quote = (value: string | number) => {
    const s = String(value ?? "");
    if (/[;"\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const lines = [header.map(quote).join(";")];
  for (const row of body) lines.push(row.map(quote).join(";"));
  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = exportFilename(opts, "csv");
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
