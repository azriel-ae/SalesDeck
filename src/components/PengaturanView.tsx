"use client";

import { useCallback, useState } from "react";
import { Banner, useToast } from "./ui";
import { IconLink } from "./icons";

interface Integration {
  drivebaseUrl: string;
  configured: boolean;
  reachable: boolean;
  latencyMs?: number;
  projectCount?: number;
  error?: string;
  usersMode: "db" | "env";
}

export default function PengaturanView({
  username,
  mode,
}: {
  username: string;
  mode: "db" | "env";
}) {
  const { toast, show, node } = useToast();

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [repeatPassword, setRepeatPassword] = useState("");
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwBusy, setPwBusy] = useState(false);

  const [integration, setIntegration] = useState<Integration | null>(null);
  const [testing, setTesting] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  const testIntegration = useCallback(async () => {
    setTesting(true);
    try {
      const res = await fetch("/api/integration");
      const body = (await res.json().catch(() => null)) as Integration | null;
      if (!res.ok) {
        setBanner("Gagal memeriksa integrasi — coba lagi");
        return;
      }
      setIntegration(body);
    } catch {
      setBanner("Koneksi bermasalah — coba lagi");
    } finally {
      setTesting(false);
    }
  }, []);

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    if (pwBusy) return;
    setPwError(null);
    if (newPassword.length < 8) {
      setPwError("Password baru minimal 8 karakter");
      return;
    }
    if (newPassword !== repeatPassword) {
      setPwError("Konfirmasi password tidak sama");
      return;
    }
    setPwBusy(true);
    try {
      const res = await fetch("/api/account/password", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        setPwError(body?.error ?? "Gagal mengganti password");
        return;
      }
      show("Password berhasil diganti");
      setCurrentPassword("");
      setNewPassword("");
      setRepeatPassword("");
    } catch {
      setPwError("Koneksi bermasalah — coba lagi");
    } finally {
      setPwBusy(false);
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Pengaturan</h1>
          <p className="sub">Akun kamu dan status koneksi Drivebase.</p>
        </div>
      </div>

      {banner && <Banner>{banner}</Banner>}

      <div className="set-grid">
        {/* ----- akun ----- */}
        <section className="card">
          <div className="card-head">
            <div>
              <h2>Akun kamu</h2>
              <span className="sub">
                masuk sebagai <b>{username}</b>
              </span>
            </div>
          </div>

          {mode === "db" ? (
            <form onSubmit={changePassword}>
              <div className="field" style={{ marginBottom: 12 }}>
                <label htmlFor="cur-pw">Password saat ini</label>
                <input
                  id="cur-pw"
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  autoComplete="current-password"
                />
              </div>
              <div className="field" style={{ marginBottom: 12 }}>
                <label htmlFor="new-pw">Password baru</label>
                <input
                  id="new-pw"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="minimal 8 karakter"
                  autoComplete="new-password"
                />
              </div>
              <div className="field" style={{ marginBottom: 14 }}>
                <label htmlFor="rep-pw">Ulangi password baru</label>
                <input
                  id="rep-pw"
                  type="password"
                  value={repeatPassword}
                  onChange={(e) => setRepeatPassword(e.target.value)}
                  autoComplete="new-password"
                />
              </div>
              {pwError && <p className="hint" style={{ color: "var(--danger)", margin: "0 0 10px" }}>{pwError}</p>}
              <button className="btn btn-primary" type="submit" disabled={pwBusy || !currentPassword || !newPassword}>
                {pwBusy ? "Menyimpan…" : "Ganti password"}
              </button>
            </form>
          ) : (
            <p style={{ fontSize: 14, color: "var(--ink-soft)", margin: 0 }}>
              Penyimpanan akun belum aktif — ganti password bisa dipakai setelah aktif.
            </p>
          )}
        </section>

        {/* ----- integrasi ----- */}
        <section className="card">
          <div className="card-head">
            <div>
              <h2>Integrasi Drivebase</h2>
              <span className="sub">status koneksi & token</span>
            </div>
            <button className="btn btn-ghost btn-small" onClick={testIntegration} disabled={testing}>
              {testing ? "Menguji…" : "Tes koneksi"}
            </button>
          </div>

          <div className="kv"><span>DRIVEBASE_URL</span><b>{integration ? (integration.configured ? "terisi" : "belum diisi") : "—"}</b></div>
          <div className="kv">
            <span>Status</span>
            {integration ? (
              integration.reachable ? (
                <b>
                  <span className="status-dot ok" />
                  terhubung
                  {integration.latencyMs !== undefined && ` · ${integration.latencyMs} ms`}
                </b>
              ) : (
                <b><span className="status-dot err" />tidak terhubung</b>
              )
            ) : (
              <b>belum dites</b>
            )}
          </div>
          <div className="kv"><span>Project terdaftar</span><b>{integration?.projectCount ?? "—"}</b></div>
          <div className="kv"><span>Penyimpanan akun</span><b>{integration ? (integration.usersMode === "db" ? "aktif" : "belum aktif") : "—"}</b></div>

          {integration && !integration.reachable && integration.error && (
            <p className="hint" style={{ color: "var(--danger)", marginTop: 10 }}>
              {integration.error}
            </p>
          )}
          {integration?.drivebaseUrl && (
            <p className="hint" style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 10, wordBreak: "break-all" }}>
              <IconLink size={14} /> {integration.drivebaseUrl}
            </p>
          )}
        </section>
      </div>

      {toast && node}
    </>
  );
}
