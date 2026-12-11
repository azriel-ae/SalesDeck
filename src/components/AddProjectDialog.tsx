"use client";

import { useState } from "react";

interface Props {
  onClose: () => void;
  onCreated: (idProject: string) => void;
}

/**
 * Adds a project by hand-typed id_project. The id must match the literal
 * the command's SQL uses ('coratcoret' AS id_project) — that exact string
 * is what ties sent rows to this project, so data can never mix.
 */
export default function AddProjectDialog({ onClose, onCreated }: Props) {
  const [idProject, setIdProject] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ idProject, name }),
      });
      const body = (await res.json().catch(() => null)) as
        | { error?: string; project?: { idProject: string } }
        | null;
      if (!res.ok) {
        setError(body?.error ?? "Gagal menambah project");
        return;
      }
      onCreated(body?.project?.idProject ?? idProject.trim());
    } catch {
      setError("Koneksi bermasalah — coba lagi");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="overlay" onClick={onClose} role="presentation">
      <form
        className="dialog"
        onClick={(e) => e.stopPropagation()}
        onSubmit={submit}
      >
        <h2>Tambah project baru</h2>
        <p className="hint">
          Tulis id_project secara manual — harus sama dengan literal di SQL
          command di Drivebase, mis. <code>&apos;coratcoret&apos; AS id_project</code>.
        </p>
        <div className="field">
          <label htmlFor="id_project">id_project *</label>
          <input
            id="id_project"
            type="text"
            value={idProject}
            onChange={(e) => setIdProject(e.target.value)}
            placeholder="mis. coratcoret"
            autoFocus
          />
        </div>
        <div className="field">
          <label htmlFor="proj_name">Nama project</label>
          <input
            id="proj_name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="mis. Corat Coret (opsional)"
          />
        </div>
        {error && <p className="field-error">{error}</p>}
        <div className="dialog-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Batal
          </button>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={busy || !idProject.trim()}
          >
            {busy ? "Menyimpan…" : "Simpan project"}
          </button>
        </div>
      </form>
    </div>
  );
}
