export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    public body: Record<string, unknown> = {},
  ) {
    super(code);
  }
}

let baseUrl = "http://localhost:3000/v1";
let token: string | null = null;
let onUnauthorized: (() => void) | null = null;

/** Called once by each app with its EXPO_PUBLIC_API_URL. */
export function configureApi(url: string) {
  baseUrl = url.replace(/\/$/, "");
}
export function setApiToken(t: string | null) {
  token = t;
}
export function setOnUnauthorized(fn: () => void) {
  onUnauthorized = fn;
}

/** JSON request to the Shaeen Adolt API. Errors become ApiError with the server's `code` (or "network"). */
export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${baseUrl}${path}`, {
      method: init.method ?? (init.body ? "POST" : "GET"),
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: init.body ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw new ApiError(0, "network");
  }
  return answer<T>(res);
}

async function answer<T>(res: Response): Promise<T> {
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && token) onUnauthorized?.();
    throw new ApiError(res.status, data?.code ?? "generic", data ?? {});
  }
  return data as T;
}

/**
 * Upload a picked image (multipart field `file`). `uri` is what the image picker returns: a file URI on
 * phones, a blob or data URI on the web.
 */
export async function apiUpload<T>(path: string, file: { uri: string; name: string; type: string }, web = typeof document !== "undefined"): Promise<T> {
  const form = new FormData();
  let res: Response;
  try {
    if (web) form.append("file", await (await fetch(file.uri)).blob(), file.name);
    else form.append("file", file as unknown as Blob); // React Native reads { uri, name, type }
    res = await fetch(`${baseUrl}${path}`, { method: "POST", headers: token ? { Authorization: `Bearer ${token}` } : {}, body: form });
  } catch {
    throw new ApiError(0, "network");
  }
  return answer<T>(res);
}

/** Address of an uploaded file by its name. */
export function fileUrl(name: string) {
  return `${baseUrl}/files/${name}`;
}
