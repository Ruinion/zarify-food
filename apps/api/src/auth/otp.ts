import { Injectable, Logger } from "@nestjs/common";

/**
 * Where a sign-in code goes.
 * - `prelude`: Prelude (prelude.so) makes the code, delivers it over Telegram, WhatsApp, Viber or SMS (it picks
 *   the channel and falls back on its own) and checks it.
 * - `log`: the API makes the code and writes it to the log. Development only, except for the numbers in
 *   OTP_LOG_PHONES while production has no Prelude key yet (see otpRoute).
 * - `off`: no code is sent; sign-in answers `otp_unavailable`.
 */
export type OtpRoute = "prelude" | "log" | "off";

const ROUTES: readonly OtpRoute[] = ["prelude", "log", "off"];

/**
 * A Russian number: +7, except Kazakhstan's +7 6xx and +7 7xx. Russia gets its own provider: there,
 * WhatsApp is blocked and the law (41-FZ) keeps aggregators from sending codes through foreign messengers.
 */
export function isRussianNumber(phone: string): boolean {
  return /^\+7[0-589]/.test(phone);
}

/** Whether a number is in a comma-separated list. */
const listed = (phone: string, list: string | undefined): boolean => (list ?? "").split(",").some((p) => p.trim() === phone);

/** Production without a Prelude key yet, and a number in OTP_LOG_PHONES (comma separated): the operator's. */
function operatorPhone(phone: string, env: NodeJS.ProcessEnv): boolean {
  return env.NODE_ENV === "production" && !env.PRELUDE_API_KEY && listed(phone, env.OTP_LOG_PHONES);
}

/**
 * The route for a phone number. Every country except Russia goes through OTP_PROVIDER (default: `prelude`
 * once PRELUDE_API_KEY is set); Russia through OTP_PROVIDER_RU (default: `off` in production). `log` is
 * refused in production, since it would put codes in the logs, with one exception: until PRELUDE_API_KEY is
 * set, the numbers in OTP_LOG_PHONES get their codes in the log (or OTP_FIXED_CODE, see fixedOtpCode), so
 * whoever runs the server can sign in as the first admin. The exception ends by itself once Prelude has its key;
 * from then on the numbers in OTP_PRELUDE_PHONES get codes through Prelude even where their country is off, so an
 * admin with a Russian number is not locked out.
 */
export function otpRoute(phone: string, env: NodeJS.ProcessEnv = process.env): OtpRoute {
  const production = env.NODE_ENV === "production";
  if (operatorPhone(phone, env)) return "log";
  if (env.PRELUDE_API_KEY && listed(phone, env.OTP_PRELUDE_PHONES)) return "prelude";
  const pick = (value: string | undefined, fallback: OtpRoute): OtpRoute => {
    const v = (value ?? "").trim().toLowerCase();
    const route = (ROUTES as readonly string[]).includes(v) ? (v as OtpRoute) : fallback;
    return route === "log" && production ? "off" : route;
  };
  if (isRussianNumber(phone)) return pick(env.OTP_PROVIDER_RU, production ? "off" : "log");
  return pick(env.OTP_PROVIDER, env.PRELUDE_API_KEY ? "prelude" : production ? "off" : "log");
}

/** Channels Prelude can be asked to try first (its `preferred_channel`). */
const CHANNELS = ["telegram", "whatsapp", "viber", "sms", "rcs", "zalo"];

/** Afghanistan: WhatsApp first, since an SMS there costs many times a WhatsApp code. */
const DEFAULT_PREFERRED = "+93=whatsapp";

/**
 * The channel to try first for a number, from OTP_PREFERRED_CHANNELS: `+93=whatsapp,+992=telegram`, the longest
 * matching prefix wins. Prelude still moves on to its other channels, SMS included, when this one can't deliver.
 * Undefined for countries not listed: Prelude picks. Set it empty to let Prelude pick everywhere.
 */
export function preferredChannel(phone: string, env: NodeJS.ProcessEnv = process.env): string | undefined {
  return (env.OTP_PREFERRED_CHANNELS ?? DEFAULT_PREFERRED)
    .split(",")
    .map((rule) => rule.split("=").map((s) => s.trim().toLowerCase()) as [string, string?])
    .filter(([prefix, channel]) => /^\+\d+$/.test(prefix) && CHANNELS.includes(channel ?? "") && phone.startsWith(prefix))
    .sort((a, b) => b[0].length - a[0].length)[0]?.[1];
}

/** What the anti-fraud checks get to see about the person asking for a code. */
export interface OtpSignals {
  ip?: string;
  userAgent?: string;
  platform?: "ios" | "android" | "web";
  /** The app's language, for the message text. */
  locale?: string;
  /** The number already has an account (a sign-in rather than a sign-up). */
  existingUser?: boolean;
}

export type PreludeStart =
  | { ok: true; id: string; channel?: string }
  | { ok: false; reason: "phone_invalid" | "too_many" | "blocked"; detail?: string };

export type PreludeCheck = "success" | "failure" | "expired";

/** Prelude did not answer, or answered with an error we can't show the user as theirs. */
export class OtpProviderError extends Error {}

/** Codes are 4 digits: both apps have four boxes and the API checks 4 digits. */
export const CODE_LENGTH = 4;

/**
 * The code an OTP_LOG_PHONES number gets every time when OTP_FIXED_CODE (4 digits) is set, instead of a new one
 * in the log; undefined for every other number, outside production and once Prelude has its key.
 */
export function fixedOtpCode(phone: string, env: NodeJS.ProcessEnv = process.env): string | undefined {
  const code = (env.OTP_FIXED_CODE ?? "").trim();
  return operatorPhone(phone, env) && new RegExp(`^\\d{${CODE_LENGTH}}$`).test(code) ? code : undefined;
}

/**
 * Store review accounts: Google Play and App Store reviewers can't receive our codes, so the numbers in
 * OTP_REVIEW_PHONES sign in with OTP_REVIEW_CODE in production, with or without Prelude. The sign-in code
 * refuses it for admins (see AuthService.requestCode), so a review number can't open the admin panel.
 */
export function reviewOtpCode(phone: string, env: NodeJS.ProcessEnv = process.env): string | undefined {
  const code = (env.OTP_REVIEW_CODE ?? "").trim();
  if (env.NODE_ENV !== "production" || !new RegExp(`^\\d{${CODE_LENGTH}}$`).test(code)) return undefined;
  return listed(phone, env.OTP_REVIEW_PHONES) ? code : undefined;
}

/** Where a code's message stands, as the apps are told. */
export type OtpDelivery = "pending" | "delivered" | "undeliverable";

/** The part of Prelude's verification history (GET /v2/verification/phone/history/{id}) that is read here. */
export interface PreludeHistory {
  id: string;
  status?: string;
  lifecycle?: {
    events?: { type?: string; attempt?: PreludeAttempt | null }[];
    total_cost?: { amount: string; currency: string } | null;
  } | null;
}
interface PreludeAttempt {
  channel?: string | null;
  status?: string | null;
  delivery_status?: string | null;
  delivery_events?: { received_at: string; status: string }[] | null;
}

/** What is kept of a history: the latest message's delivery, the channel it went on, Prelude's outcome and cost. */
export interface OtpDeliveryInfo {
  delivery: OtpDelivery | null;
  deliveredAt: Date | null;
  channel: string | null;
  sends: number;
  outcome: string | null;
  cost: string | null;
  costCurrency: string | null;
}

const DELIVERED = new Set(["delivered", "read"]);
const FAILED = new Set(["undeliverable", "expired"]);

/** One message's state: its delivery report when there is one, else its latest delivery event, else whether it went out. */
function attemptDelivery(a: PreludeAttempt): OtpDelivery {
  const last = a.delivery_events?.at(-1)?.status;
  const s = a.delivery_status && a.delivery_status !== "unknown" ? a.delivery_status : last;
  if (s && DELIVERED.has(s)) return "delivered";
  if ((s && FAILED.has(s)) || a.status === "failed") return "undeliverable";
  return "pending";
}

/**
 * Read a verification's history. A code counts as delivered once any message reached the phone (Prelude may
 * have moved on to SMS after Telegram); as undeliverable only when its latest message could not be delivered.
 */
export function readHistory(h: PreludeHistory): OtpDeliveryInfo {
  const attempts = (h.lifecycle?.events ?? []).filter((e) => e.type === "attempt" && e.attempt).map((e) => e.attempt!);
  const states = attempts.map(attemptDelivery);
  const hit = states.indexOf("delivered");
  const shown = hit >= 0 ? attempts[hit] : attempts.at(-1);
  const deliveredAt = hit >= 0 ? (attempts[hit]!.delivery_events ?? []).find((e) => DELIVERED.has(e.status))?.received_at : undefined;
  const cost = h.lifecycle?.total_cost;
  return {
    delivery: hit >= 0 ? "delivered" : (states.at(-1) ?? null),
    deliveredAt: deliveredAt ? new Date(deliveredAt) : null,
    channel: shown?.channel ?? null,
    sends: attempts.length,
    outcome: h.status ?? null,
    cost: cost?.amount ?? null,
    costCurrency: cost?.currency ?? null,
  };
}

/** The first Prelude verification id (`vrf_…`) anywhere in a webhook's body, whatever its event type. */
export function verificationIdIn(body: unknown, depth = 0): string | null {
  if (typeof body === "string") return /^vrf_[A-Za-z0-9_+-]{3,}$/.test(body) ? body : null;
  if (!body || typeof body !== "object" || depth > 4) return null;
  for (const v of Object.values(body as Record<string, unknown>)) {
    const id = verificationIdIn(v, depth + 1);
    if (id) return id;
  }
  return null;
}

/**
 * Prelude Verify API v2 (https://docs.prelude.so). Plain fetch, two calls: start a verification and check a
 * code. The API key stays on the server (PRELUDE_API_KEY); PRELUDE_API_URL is for tests.
 */
@Injectable()
export class PreludeClient {
  private readonly log = new Logger("Prelude");

  private async call<T>(path: string, body: object | null): Promise<{ status: number; json: T & { code?: string; message?: string } }> {
    const key = process.env.PRELUDE_API_KEY;
    if (!key) throw new OtpProviderError("PRELUDE_API_KEY is not set");
    const url = `${(process.env.PRELUDE_API_URL ?? "https://api.prelude.dev").replace(/\/$/, "")}${path}`;
    let res: Response;
    try {
      res = await fetch(url, {
        method: body ? "POST" : "GET",
        headers: { Authorization: `Bearer ${key}`, ...(body ? { "Content-Type": "application/json" } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}),
        signal: AbortSignal.timeout(Number(process.env.PRELUDE_TIMEOUT_MS) || 10_000),
      });
    } catch (e) {
      this.log.error(`${path}: ${(e as Error).message}`);
      throw new OtpProviderError((e as Error).message);
    }
    const json = (await res.json().catch(() => ({}))) as T & { code?: string; message?: string };
    return { status: res.status, json };
  }

  async start(phone: string, s: OtpSignals, correlationId: string): Promise<PreludeStart> {
    const preferred = preferredChannel(phone);
    const { status, json } = await this.call<{ id: string; status: string; reason?: string; channels?: string[] }>("/v2/verification", {
      target: { type: "phone_number", value: phone },
      options: {
        code_size: CODE_LENGTH,
        ...(s.locale ? { locale: s.locale } : {}),
        ...(preferred ? { preferred_channel: preferred } : {}),
        ...(process.env.PRELUDE_TEMPLATE_ID ? { template_id: process.env.PRELUDE_TEMPLATE_ID } : {}),
        ...(process.env.PRELUDE_CALLBACK_URL ? { callback_url: process.env.PRELUDE_CALLBACK_URL } : {}),
      },
      signals: {
        ...(s.ip ? { ip: s.ip } : {}),
        ...(s.userAgent ? { user_agent: s.userAgent } : {}),
        ...(s.platform ? { device_platform: s.platform } : {}),
        ...(s.existingUser !== undefined ? { existing_user: s.existingUser } : {}),
      },
      metadata: { correlation_id: correlationId },
    });
    if (status >= 400) {
      // Prelude says why in `code`; a number it can't send to is the user's typo, the rest is ours.
      if (status < 500 && /phone/.test(json.code ?? "")) return { ok: false, reason: "phone_invalid", detail: json.code };
      this.log.error(`verification: HTTP ${status} ${json.code ?? ""} ${json.message ?? ""}`);
      throw new OtpProviderError(`HTTP ${status}`);
    }
    if (json.status === "blocked") {
      const reason = json.reason ?? "";
      this.log.warn(`verification blocked for ${phone.slice(0, -4)}****: ${reason}`);
      if (reason === "invalid_phone_number" || reason === "invalid_phone_line") return { ok: false, reason: "phone_invalid", detail: reason };
      if (reason === "repeated_attempts") return { ok: false, reason: "too_many", detail: reason };
      return { ok: false, reason: "blocked", detail: reason };
    }
    // success, retry (a resend within the same window), challenged (sent over messengers only),
    // shadow_blocked (a dry run of a block rule: still sent).
    return { ok: true, id: json.id, channel: json.channels?.[0] };
  }

  async check(phone: string, code: string): Promise<PreludeCheck> {
    const { status, json } = await this.call<{ status: string }>("/v2/verification/check", {
      target: { type: "phone_number", value: phone },
      code,
    });
    if (status >= 400) {
      this.log.error(`check: HTTP ${status} ${json.code ?? ""} ${json.message ?? ""}`);
      throw new OtpProviderError(`HTTP ${status}`);
    }
    if (json.status === "success") return "success";
    if (json.status === "expired_or_not_found") return "expired";
    return "failure";
  }

  /** Everything Prelude recorded about one verification: its messages, their delivery, the outcome and cost. */
  async history(id: string): Promise<PreludeHistory> {
    const { status, json } = await this.call<PreludeHistory>(`/v2/verification/phone/history/${encodeURIComponent(id)}`, null);
    if (status >= 400) {
      this.log.error(`history: HTTP ${status} ${json.code ?? ""} ${json.message ?? ""}`);
      throw new OtpProviderError(`HTTP ${status}`);
    }
    return json;
  }
}
