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
