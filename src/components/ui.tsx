"use client";

import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { IconAlert, IconCheck, IconWallet } from "./icons";

/* ---------------------------------------------------------------- */
/* Toast                                                              */
/* ---------------------------------------------------------------- */

export function useToast() {
  const [toast, setToast] = useState<{ msg: string; err?: boolean } | null>(null);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(t);
  }, [toast]);
  return {
    toast,
    show: (msg: string, err = false) => setToast({ msg, err }),
    node: toast ? (
      <div className={toast.err ? "toast err" : "toast"} role="status">
        <span className="dot" />
        {toast.msg}
      </div>
    ) : null,
  };
}

/* ---------------------------------------------------------------- */
/* Confirm dialog                                                     */
/* ---------------------------------------------------------------- */

export function ConfirmDialog({
  title,
  body,
  confirmLabel = "Hapus",
  busy = false,
  danger = true,
  onConfirm,
  onClose,
}: {
  title: string;
  body: ReactNode;
  confirmLabel?: string;
  busy?: boolean;
  danger?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <div className="overlay" onClick={busy ? undefined : onClose} role="presentation">
      <div
        className={danger ? "dialog danger" : "dialog"}
        onClick={(e) => e.stopPropagation()}
      >
        <h2>{title}</h2>
        <p className="hint">{body}</p>
        <div className="dialog-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            Batal
          </button>
          <button
            type="button"
            className={danger ? "btn btn-danger" : "btn btn-primary"}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? "Memproses…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- */
/* Stat card                                                          */
/* ---------------------------------------------------------------- */

export function Stat({
  k,
  value,
  note,
  icon,
  accent = false,
  small = false,
  delta,
  tint,
}: {
  k: string;
  value: ReactNode;
  note?: ReactNode;
  icon?: ReactNode;
  accent?: boolean;
  small?: boolean;
  /** Fractional change vs the previous month (0.12 = +12%); null = hidden. */
  delta?: number | null;
  /** Icon bubble tint: g = emerald, b = info blue, w = amber. */
  tint?: "g" | "b" | "w";
}) {
  return (
    <div className={accent ? "stat accent" : "stat"}>
      <div className="k">
        {icon && <span className={tint ? `ico t-${tint}` : "ico"}>{icon}</span>}
        {k}
      </div>
      <div className="v" style={small ? { fontSize: 17 } : undefined}>
        {value}
      </div>
      {delta != null && Number.isFinite(delta) && (
        <span className={delta >= 0 ? "delta up" : "delta down"}>
          {delta >= 0 ? "▲" : "▼"} {Math.abs(Math.round(delta * 100))}% vs bulan lalu
        </span>
      )}
      {note != null && <div className="n">{note}</div>}
    </div>
  );
}

/* ---------------------------------------------------------------- */
/* Empty & loader                                                     */
/* ---------------------------------------------------------------- */

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <h2>{title}</h2>
      {children && <p>{children}</p>}
    </div>
  );
}

export function LoadingGhost({ label = "Memuat data…" }: { label?: string }) {
  return (
    <div className="ghost">
      <span className="spin" style={{ borderColor: "var(--line-strong)", borderTopColor: "var(--accent)" }} />
      {label}
    </div>
  );
}

export function Banner({ children }: { children: ReactNode }) {
  return (
    <div className="banner" role="alert">
      <IconAlert size={16} style={{ verticalAlign: "-3px", marginRight: 8 }} />
      {children}
    </div>
  );
}

export function MoneyIcon() {
  return <IconWallet size={15} />;
}

export function CheckIcon() {
  return <IconCheck size={15} />;
}
