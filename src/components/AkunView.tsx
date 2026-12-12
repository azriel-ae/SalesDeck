"use client";

import { useCallback, useEffect, useState } from "react";
import { Banner, ConfirmDialog, EmptyState, LoadingGhost, useToast } from "./ui";
import { IconPlus, IconRefresh, IconTrash, IconUsers } from "./icons";
import { formatDate, formatDateTime } from "@/lib/format";
import type { AccountUser } from "@/lib/types";

const USERNAME_HINT = "3–32 karakter: huruf, angka, titik, underscore, strip";

export default function AkunView({
  mode,
  currentUsername,
}: {
  mode: "db" | "env";
  currentUsername: string;
}) {
  const { toast, show, node } = useToast();
  const [users, setUsers] = useState<AccountUser[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"staff" | "admin">("staff");
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [confirmDel, setConfirmDel] = useState<AccountUser | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/users");
      const body = (await res.json().catch(() => null)) as
        | { users?: AccountUser[]; error?: string }
        | null;
      if (!res.ok) {
        setBanner(body?.error ?? "Gagal memuat akun");
        return;
      }
      setUsers(body?.users ?? []);
      setBanner(null);
    } catch {
      setBanner("Koneksi bermasalah — coba lagi");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (mode === "db") load();
  }, [mode, load]);

  async function createUser(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setDialogError(null);
    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ username, password, role }),
      });
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        setDialogError(body?.error ?? "Gagal menambah akun");
        return;
      }
      show(`Akun “${username.trim()}” dibuat — bisa langsung dipakai untuk masuk`);
      setDialogOpen(false);
      setUsername("");
      setPassword("");
      setRole("staff");
      await load();
    } catch {
      setDialogError("Koneksi bermasalah — coba lagi");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (!confirmDel) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/users/${encodeURIComponent(confirmDel.id)}`, {
        method: "DELETE",
      });
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        show(body?.error ?? "Gagal menghapus akun", true);
        return;
      }
      show(`Akun “${confirmDel.username}” dihapus`);
      setConfirmDel(null);
      await load();
    } catch {
      show("Koneksi bermasalah — coba lagi", true);
    } finally {
      setDeleting(false);
    }
  }

  // ----- env mode: setup guidance -----
  if (mode !== "db") {
    return (
      <>
        <div className="page-head">
          <div>
            <h1>Kelola Akun</h1>
            <p className="sub">Buat akun untuk anggota tim lain agar bisa masuk ke SalesDeck.</p>
          </div>
        </div>
        <div className="card">
          <div className="card-head">
            <h2>Aktifkan dulu penyimpanan akun</h2>
            <span className="sub">butuh satu env var lagi</span>
          </div>
          <p style={{ marginTop: 0, fontSize: 14, color: "var(--ink-soft)" }}>
            Sekarang SalesDeck berjalan dengan <b>satu akun dari env</b> (
            <code>SALESDECK_USERNAME</code> / <code>SALESDECK_PASSWORD</code>) dan belum
            punya tempat menyimpan daftar akun. Aktifkan mode database supaya halaman ini bisa
            membuat akun untuk orang lain:
          </p>
          <ol style={{ lineHeight: 1.9, fontSize: 14 }}>
            <li>
              Buat satu Postgres baru (mis. project baru gratis di{" "}
              <b>neon.tech</b>) — tidak perlu sama dengan database Drivebase, dan{" "}
              <b>repo Drivebase tidak disentuh sama sekali</b>.
            </li>
            <li>
              Copy connection string-nya (formatnya{" "}
              <code>postgresql://…?sslmode=require</code>), lalu di Vercel project
              SalesDeck: <b>Settings → Environment Variables</b>.
            </li>
            <li>
              Tambah <code>DATABASE_URL</code> dengan nilai connection string tadi, lalu
              redeploy.
            </li>
            <li>
              Buka halaman ini lagi — SalesDeck otomatis membuat tabel{" "}
              <code>sd_users</code> dan mengisi admin awal dari username/password env yang
              sekarang.
            </li>
          </ol>
          <p style={{ fontSize: 13.5, color: "var(--ink-soft)", marginBottom: 0 }}>
            Setelah aktif, kamu bisa membuat akun staff/admin lengkap dengan ganti password
            sendiri — password disimpan sebagai hash scrypt, bukan teks polos.
          </p>
        </div>
        {node}
      </>
    );
  }

  // ----- db mode: user table -----
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Kelola Akun</h1>
          <p className="sub">
            Akun yang bisa masuk ke SalesDeck. Role <b>staff</b> hanya bisa melihat data —
            admin bisa mengelola.
          </p>
        </div>
        <div className="actions">
          <button className="btn btn-primary" onClick={() => setDialogOpen(true)}>
            <IconPlus size={16} /> Buat akun
          </button>
          <button className="iconbtn" title="Muat ulang" onClick={load} disabled={loading}>
            <IconRefresh size={16} />
          </button>
        </div>
      </div>

      {banner && <Banner>{banner}</Banner>}

      {users === null || loading ? (
        <LoadingGhost label="Memuat akun…" />
      ) : users.length === 0 ? (
        <EmptyState title="Belum ada akun">
          Klik <b>Buat akun</b> untuk menambah anggota tim.
        </EmptyState>
      ) : (
        <section className="table-card">
          <div className="table-head">
            <div>
              <h2>Daftar akun</h2>
              <span className="count num">{users.length} akun</span>
            </div>
            <span className="chip accent"><IconUsers size={14} /> mode database aktif</span>
          </div>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Akun</th>
                  <th>Role</th>
                  <th>Dibuat</th>
                  <th>Login terakhir</th>
                  <th aria-label="aksi" />
                </tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const self = u.username.toLowerCase() === currentUsername.toLowerCase();
                  return (
                    <tr key={u.id}>
                      <td>
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
                          <span className={u.role === "admin" ? "av-sm b" : "av-sm"}>
                            {u.username.slice(0, 2)}
                          </span>
                          <b>{u.username}</b>
                          {self && <span className="chip">kamu</span>}
                        </span>
                      </td>
                      <td>
                        <span className={u.role === "admin" ? "role-tag" : "role-tag staff"}>
                          {u.role}
                        </span>
                      </td>
                      <td className="muted">{formatDate(u.createdAt)}</td>
                      <td className="muted">
                        {u.lastLogin ? formatDateTime(u.lastLogin) : "belum pernah"}
                      </td>
                      <td>
                        {!self && (
                          <button
                            className="row-del"
                            title="Hapus akun ini"
                            onClick={() => setConfirmDel(u)}
                          >
                            <IconTrash size={15} />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {dialogOpen && (
        <div className="overlay" role="presentation">
          <form className="dialog" onSubmit={createUser}>
            <h2>Buat akun baru</h2>
            <p className="hint">
              Anggota tim bisa langsung masuk dengan username dan password ini di halaman
              login.
            </p>
            <div className="field">
              <label htmlFor="u-name">Username</label>
              <input
                id="u-name"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="mis. riyan"
                autoFocus
              />
              <span className="hint">{USERNAME_HINT}</span>
            </div>
            <div className="field">
              <label htmlFor="u-pass">Password</label>
              <input
                id="u-pass"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="minimal 8 karakter"
              />
            </div>
            <div className="field">
              <label htmlFor="u-role">Role</label>
              <select id="u-role" value={role} onChange={(e) => setRole(e.target.value as "staff" | "admin")}>
                <option value="staff">staff — lihat data & export saja</option>
                <option value="admin">admin — kelola semua</option>
              </select>
            </div>
            {dialogError && <p className="field-error">{dialogError}</p>}
            <div className="dialog-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setDialogOpen(false)} disabled={busy}>
                Batal
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={busy || !username.trim() || password.length < 8}
              >
                {busy ? "Menyimpan…" : "Buat akun"}
              </button>
            </div>
          </form>
        </div>
      )}

      {confirmDel && (
        <ConfirmDialog
          title={`Hapus akun “${confirmDel.username}”?`}
          body="Akun ini tidak akan bisa masuk lagi. Data penjualan tidak terpengaruh."
          busy={deleting}
          onConfirm={handleDelete}
          onClose={() => !deleting && setConfirmDel(null)}
        />
      )}

      {node}
    </>
  );
}
