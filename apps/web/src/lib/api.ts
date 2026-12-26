export type Role = "DOCTOR" | "LAB_STAFF";

export interface User {
  id: number;
  username: string;
  displayName: string;
  role: Role;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Calls the API. FormData is sent as it is, anything else as JSON. */
export async function api<T>(
  path: string,
  options: { method?: "GET" | "POST"; body?: unknown } = {},
): Promise<T> {
  const { method = "GET", body } = options;
  const isForm = body instanceof FormData;
  const response = await fetch(`/api${path}`, {
    method,
    headers: body && !isForm ? { "Content-Type": "application/json" } : {},
    body: isForm ? body : body ? JSON.stringify(body) : undefined,
  });
  if (response.ok) {
    return response.status === 204 ? (undefined as T) : response.json();
  }
  if (response.status === 401 && path !== "/auth/login") {
    // A full page load also clears every cached result from memory.
    window.location.assign("/login");
  }
  const error = await response.json().catch(() => null);
  throw new ApiError(
    response.status,
    response.status === 429
      ? "Too many attempts. Wait a minute and try again."
      : typeof error?.message === "string"
        ? error.message
        : "Something went wrong. Please try again.",
  );
}

export interface Page<T> {
  items: T[];
  total: number;
  pageSize: number;
}

export interface ImportSummary {
  id: number;
  lab: string;
  filename: string;
  uploadedBy: string;
  uploadedAt: string;
  total: number;
  imported: number;
  held: number;
}

export interface ReviewItem {
  id: number;
  lab: string;
  filename: string;
  position: string;
  sourceId: string;
  issues: { code: string; message: string }[];
  original: Record<string, unknown>;
  mayBeCritical: boolean;
  closedBy: string | null;
  closedAt: string | null;
  closedNote: string | null;
}

export type Flag = "normal" | "abnormal" | "critical";

export interface Result {
  id: number;
  patientName: string;
  nhsNumber: string;
  dateOfBirth: string;
  testCode: string;
  testName: string;
  comparator: string;
  value: number;
  unit: string;
  flag: Flag;
  collectedAt: string;
  lab: string;
  sourceId: string;
  originalValue: string;
  originalUnit: string;
  labFlag: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
  normalRange: { low: number | null; high: number | null };
  labFlagDisagrees: boolean;
  identityConflict: boolean;
  versionConflict: boolean;
  heldForPatient: number;
}

export interface ResultPage extends Page<Result> {
  held: { open: number; mayBeCritical: number };
}

export interface AuditRow {
  id: number;
  at: string;
  user: string | null;
  action: string;
  entityType: string | null;
  entityId: number | null;
  detail: Record<string, unknown>;
}
