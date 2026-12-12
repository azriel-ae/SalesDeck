export interface SalesProject {
  idProject: string;
  name: string;
  dataCount: number;
  deletedCount: number;
  lastDataAt: string | null;
  registered: boolean;
}

export interface SalesRow {
  id: string;
  idProject: string;
  payload: Record<string, unknown>;
  createdAt: string;
}

/** Public shape of an account (never carries the password/hash). */
export interface AccountUser {
  id: string;
  username: string;
  role: "admin" | "staff";
  createdAt: string;
  lastLogin: string | null;
}

export type UsersMode = "db" | "env";
