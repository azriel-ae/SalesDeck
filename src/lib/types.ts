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
