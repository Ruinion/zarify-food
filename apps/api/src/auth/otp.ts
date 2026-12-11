import { Injectable, Logger } from "@nestjs/common";

/**
 * Where a sign-in code goes.
 * - `prelude`: Prelude (prelude.so) makes the code, delivers it over Telegram, WhatsApp, Viber or SMS (it picks
 *   the channel and falls back on its own) and checks it.
 * - `log`: the API makes the code and writes it to the log. Development only: never in production.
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

/**
 * The route for a phone number. Every country except Russia goes through OTP_PROVIDER (default: `prelude`
 * once PRELUDE_API_KEY is set); Russia through OTP_PROVIDER_RU (default: `off` in production). `log` is
 * refused in production, since it would put codes in the logs.
 */
export function otpRoute(phone: string, env: NodeJS.ProcessEnv = process.env): OtpRoute {
  const production = env.NODE_ENV === "production";
  const pick = (value: string | undefined, fallback: OtpRoute): OtpRoute => {
    const v = (value ?? "").trim().toLowerCase();
    const route = (ROUTES as readonly string[]).includes(v) ? (v as OtpRoute) : fallback;
    return route === "log" && production ? "off" : route;
  };
  if (isRussianNumber(phone)) return pick(env.OTP_PROVIDER_RU, production ? "off" : "log");
  return pick(env.OTP_PROVIDER, env.PRELUDE_API_KEY ? "prelude" : production ? "off" : "log");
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
 * Prelude Verify API v2 (https://docs.prelude.so). Plain fetch, two calls: start a verification and check a
 * code. The API key stays on the server (PRELUDE_API_KEY); PRELUDE_API_URL is for tests.
 */
@Injectable()
export class PreludeClient {
  private readonly log = new Logger("Prelude");

  private async call<T>(path: string, body: object): Promise<{ status: number; json: T & { code?: string; message?: string } }> {
    const key = process.env.PRELUDE_API_KEY;
    if (!key) throw new OtpProviderError("PRELUDE_API_KEY is not set");
    const url = `${(process.env.PRELUDE_API_URL ?? "https://api.prelude.dev").replace(/\/$/, "")}${path}`;
    let res: Response;
    try {
      res = await fetch(url, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify(body),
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
    const { status, json } = await this.call<{ id: string; status: string; reason?: string; channels?: string[] }>("/v2/verification", {
      target: { type: "phone_number", value: phone },
      options: {
        code_size: CODE_LENGTH,
        ...(s.locale ? { locale: s.locale } : {}),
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
}
