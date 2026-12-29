// The App Store Connect API with the team key of the production environment (docs/APP_STORE.md, step 3):
// APP_STORE_KEY_ID, APP_STORE_ISSUER_ID and APP_STORE_KEY (the text of the .p8 file).
import { createPrivateKey, sign } from "node:crypto";

const API = process.env.APP_STORE_API ?? "https://api.appstoreconnect.apple.com";

/** The names of the secrets that are missing. */
export const missing = () => ["APP_STORE_KEY_ID", "APP_STORE_ISSUER_ID", "APP_STORE_KEY"].filter((k) => !process.env[k]?.trim());

function token() {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const text = `${b64({ alg: "ES256", kid: process.env.APP_STORE_KEY_ID.trim(), typ: "JWT" })}.${b64({ iss: process.env.APP_STORE_ISSUER_ID.trim(), iat: now, exp: now + 600, aud: "appstoreconnect-v1" })}`;
  let key;
  try {
    key = createPrivateKey(process.env.APP_STORE_KEY.trim() + "\n");
  } catch {
    throw new Error("APP_STORE_KEY is not a key: paste the whole .p8 file, with the lines BEGIN PRIVATE KEY and END PRIVATE KEY");
  }
  return `${text}.${sign("sha256", Buffer.from(text), { key, dsaEncoding: "ieee-p1363" }).toString("base64url")}`;
}

export async function apple(path, { method = "GET", data } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token()}`, ...(data ? { "Content-Type": "application/json" } : {}) },
    body: data ? JSON.stringify({ data }) : undefined,
  });
  const json = await res.json().catch(() => null);
  if (res.ok) return json;
  const e = json?.errors?.[0];
  throw Object.assign(new Error(`${e?.title ?? "error"}${e?.detail ? `: ${e.detail}` : ""} (${res.status})`), { status: res.status });
}

/** The app's record in App Store Connect, which only a person can make; null before that. */
export const findApp = async (bundleId) => (await apple(`/v1/apps?filter[bundleId]=${encodeURIComponent(bundleId)}`)).data.find((a) => a.attributes.bundleId === bundleId) ?? null;

export const revokeCertificate = (id) => apple(`/v1/certificates/${encodeURIComponent(id)}`, { method: "DELETE" });
