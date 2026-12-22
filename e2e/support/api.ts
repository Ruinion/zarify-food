import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { API } from "./env";
import { FIXTURES } from "./fixtures";

/** Demo accounts of the seed (apps/api/prisma/seed.ts). */
export const DEMO = { admin: "+998111111111", courier: "+998222222222", partner: "+998333333333" };

/** Calls the suite's API as the owner of `token`; throws on an error answer. */
export async function call<T = any>(path: string, token?: string, body?: unknown, method = body === undefined ? "GET" : "POST"): Promise<T> {
  const res = await fetch(API + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${JSON.stringify(json)}`);
  return json as T;
}

/** Sessions of an earlier run, reused while they are valid: a new code can be asked for only once a minute. */
const SESSIONS = join(dirname(FIXTURES), "sessions.json");
const readSessions = (): Record<string, string> => (existsSync(SESSIONS) ? JSON.parse(readFileSync(SESSIONS, "utf8")) : {});
const sessions = readSessions();

export async function login(phone: string): Promise<string> {
  for (;;) {
    // Another worker may have signed this account in meanwhile.
    const saved = sessions[phone] ?? readSessions()[phone];
    if (saved && (await call("/me", saved).then(() => true, () => false))) return (sessions[phone] = saved);
    delete sessions[phone];
    const sent = await fetch(`${API}/auth/otp/request`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone }) });
    if (sent.status !== 429) break;
    await new Promise((r) => setTimeout(r, 5000)); // a code was sent less than a minute ago
  }
  return (sessions[phone] = (await call<{ token: string }>("/auth/otp/verify", undefined, { phone, code: "1234" })).token);
}

/** Keeps the signed-in sessions for the tests that follow (and the next run). */
export const saveSessions = () => writeFileSync(SESSIONS, JSON.stringify(sessions));

/** A small PNG (a 4×4 grey square), standing in for a photo of a document. */
export const PHOTO = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAAAAACMmsGiAAAADklEQVR4nGNoAAIGVAIAUBQIAXAlrj8AAAAASUVORK5CYII=", "base64");

export async function upload<T = unknown>(path: string, token: string, fields: Record<string, string> = {}): Promise<T> {
  const form = new FormData();
  form.append("file", new Blob([PHOTO], { type: "image/png" }), "photo.png");
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  const res = await fetch(API + path, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form });
  if (!res.ok) throw new Error(`POST ${path}: ${res.status} ${await res.text()}`);
  return (await res.json()) as T;
}
