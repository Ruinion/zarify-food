// A small Google Play Developer API client for the workflows. It signs in with the service account's JSON key
// (the secret GOOGLE_PLAY_SERVICE_ACCOUNT) and never prints the key or the access token.
import { createSign } from "node:crypto";

const BASE = "https://androidpublisher.googleapis.com/androidpublisher/v3";

/** Trades the key for a one-hour access token. Throws with a plain reason when the key is wrong. */
export async function signIn(json) {
  let key;
  try {
    key = JSON.parse(json);
  } catch {
    throw new Error("GOOGLE_PLAY_SERVICE_ACCOUNT is missing or not JSON: paste the whole key file into the secret");
  }
  if (key.type !== "service_account" || !key.client_email || !key.private_key) {
    throw new Error('GOOGLE_PLAY_SERVICE_ACCOUNT is not a service account key (the file should have "type": "service_account")');
  }
  const aud = key.token_uri || "https://oauth2.googleapis.com/token";
  const now = Math.floor(Date.now() / 1000);
  const part = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const claims = { iss: key.client_email, scope: "https://www.googleapis.com/auth/androidpublisher", aud, iat: now, exp: now + 3600 };
  const unsigned = `${part({ alg: "RS256", typ: "JWT" })}.${part(claims)}`;
  const assertion = `${unsigned}.${createSign("RSA-SHA256").update(unsigned).sign(key.private_key, "base64url")}`;
  const res = await fetch(aud, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) throw new Error(`Google refused the key: ${data.error_description || data.error || res.status}`);
  return { email: key.client_email, project: key.project_id, token: data.access_token };
}

/** One API call; answers { status, data, message } instead of throwing, so callers can explain the error. */
export async function call(token, method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: { authorization: `Bearer ${token}`, ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text.slice(0, 300) };
  }
  return { status: res.status, data, message: data?.error?.message ?? data.raw ?? "" };
}

/** Uploads a file (an image or a bundle) to an upload endpoint, e.g. `/applications/<pkg>/edits/<id>/listings/en-US/icon`. */
export async function upload(token, path, bytes, contentType) {
  const res = await fetch(`https://androidpublisher.googleapis.com/upload/androidpublisher/v3${path}?uploadType=media`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": contentType },
    body: bytes,
  });
  const text = await res.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text.slice(0, 300) };
  }
  return { status: res.status, data, message: data?.error?.message ?? data.raw ?? "" };
}
