import "server-only";

/**
 * The only way SalesDeck touches data: the Drivebase HTTP API. There is
 * no database client here on purpose — the database that Drivebase
 * provisions (from its own DATABASE_URL) is the single database for both
 * apps, reached over /api/sales/* with a shared bearer token.
 */

const DEFAULT_TOKEN = "salesdeck-dev-token";

export function drivebaseUrl(): string {
  return (process.env.DRIVEBASE_URL ?? "").replace(/\/+$/, "");
}

function salesToken(): string {
  return process.env.SALESDECK_TOKEN ?? DEFAULT_TOKEN;
}

export class DrivebaseError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

interface Envelope<T> {
  success?: boolean;
  data?: T;
  error?: { message?: string };
}

async function salesApi<T>(path: string, init?: RequestInit): Promise<T> {
  const base = drivebaseUrl();
  if (!base) {
    throw new DrivebaseError(
      "DRIVEBASE_URL belum diisi — isi env var dengan URL deployment Drivebase",
      503,
    );
  }
  let res: Response;
  try {
    res = await fetch(`${base}${path}`, {
      ...init,
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${salesToken()}`,
        ...(init?.headers ?? {}),
      },
      cache: "no-store",
    });
  } catch {
    throw new DrivebaseError(
      "Tidak bisa menghubungi Drivebase — periksa DRIVEBASE_URL dan status deployment-nya",
      502,
    );
  }
  const body = (await res.json().catch(() => null)) as Envelope<T> | null;
  if (!res.ok || !body?.success) {
    const message =
      body?.error?.message ?? `Drivebase menolak permintaan (HTTP ${res.status})`;
    throw new DrivebaseError(message, res.status);
  }
  return body.data as T;
}

export interface DrivebaseProject {
  idProject: string;
  name: string;
  dataCount: number;
  deletedCount: number;
  lastDataAt: string | null;
  registered: boolean;
}

export interface DrivebaseRow {
  id: string;
  idProject: string;
  payload: Record<string, unknown>;
  createdAt: string;
}

export const drivebase = {
  listProjects(): Promise<{ projects: DrivebaseProject[] }> {
    return salesApi("/api/sales/projects");
  },

  addProject(idProject: string, name?: string): Promise<{ project: DrivebaseProject }> {
    return salesApi("/api/sales/projects", {
      method: "POST",
      body: JSON.stringify({ idProject, name }),
    });
  },

  listData(
    project: string,
  ): Promise<{ project: string; count: number; rows: DrivebaseRow[] }> {
    return salesApi(`/api/sales/data?project=${encodeURIComponent(project)}`);
  },

  deleteRow(id: string): Promise<{ id: string; deleted: boolean }> {
    return salesApi(`/api/sales/data/${encodeURIComponent(id)}`, { method: "DELETE" });
  },

  deleteProjectData(project: string): Promise<{ project: string; deleted: number }> {
    return salesApi(`/api/sales/data?project=${encodeURIComponent(project)}`, {
      method: "DELETE",
    });
  },
};
