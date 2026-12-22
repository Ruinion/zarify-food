export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    public body: Record<string, unknown> = {},
  ) {
    super(code);
  }
}

export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3000/v1").replace(/\/$/, "");
const BASE = API_URL;
const KEY = "zarify-web-token";
let onUnauthorized: (() => void) | null = null;

export const tokenStore = {
  get: () => (typeof window === "undefined" ? null : window.localStorage.getItem(KEY)),
  set: (t: string | null) => (t ? window.localStorage.setItem(KEY, t) : window.localStorage.removeItem(KEY)),
};
export function setOnUnauthorized(fn: () => void) {
  onUnauthorized = fn;
}

/** JSON (or FormData) request to the Shaeen Adolt API. Errors become ApiError with the server's `code` (or "network"). */
export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const token = tokenStore.get();
  const form = typeof FormData !== "undefined" && init.body instanceof FormData;
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      method: init.method ?? (init.body !== undefined ? "POST" : "GET"),
      // FormData (file uploads) sets its own multipart Content-Type.
      headers: { ...(form ? {} : { "Content-Type": "application/json" }), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: init.body === undefined ? undefined : form ? (init.body as FormData) : JSON.stringify(init.body),
    });
  } catch {
    throw new ApiError(0, "network");
  }
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && token) onUnauthorized?.();
    throw new ApiError(res.status, data?.code ?? "generic", data ?? {});
  }
  return data as T;
}
