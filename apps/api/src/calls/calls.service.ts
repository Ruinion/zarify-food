import { Injectable, Logger } from "@nestjs/common";

/**
 * How a customer and a courier call each other without seeing each other's number.
 * - `twilio`: Twilio calls the person who tapped "Call" from Shaeen Adolt's number (CALLS_FROM) and, once they
 *   answer, dials the other side from the same number. Needs TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, CALLS_FROM.
 * - `log`: no real call; the bridge is written to the log (and kept in `outbox`). Development and tests.
 * - `off`: no masked calls: couriers see the customer's number and call it themselves, as before.
 */
export type CallRoute = "twilio" | "log" | "off";

const ROUTES: readonly CallRoute[] = ["twilio", "log", "off"];

/** CALLS picks the route; by default `twilio` once its account is set, else `log` (`off` in production). */
export function callRoute(env: NodeJS.ProcessEnv = process.env): CallRoute {
  const v = (env.CALLS ?? "").trim().toLowerCase();
  if ((ROUTES as readonly string[]).includes(v)) return v === "log" && env.NODE_ENV === "production" ? "off" : (v as CallRoute);
  if (env.TWILIO_ACCOUNT_SID) return "twilio";
  return env.NODE_ENV === "production" ? "off" : "log";
}

export class CallFailed extends Error {}

const xml = (s: string) => s.replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`);

@Injectable()
export class CallsService {
  private readonly log = new Logger("Calls");
  /** Bridges made in `log` mode, newest last (for tests and local development). */
  readonly outbox: { from: string; to: string }[] = [];

  get route(): CallRoute {
    return callRoute();
  }

  /** Whether numbers are hidden: calls go through Shaeen Adolt's number. */
  get masked(): boolean {
    return this.route !== "off";
  }

  /** Ring `from` (the person who asked) and connect them to `to`; both see only Shaeen Adolt's number. Returns the provider's id. */
  async bridge(from: string, to: string): Promise<string> {
    const route = this.route;
    if (route === "off") throw new CallFailed("calls are off");
    if (route === "log") {
      this.outbox.push({ from, to });
      this.log.log(`call ${from.slice(0, -4)}**** -> ${to.slice(0, -4)}****`);
      return `log-${this.outbox.length}`;
    }
    const sid = process.env.TWILIO_ACCOUNT_SID ?? "";
    const token = process.env.TWILIO_AUTH_TOKEN ?? "";
    const number = process.env.CALLS_FROM ?? "";
    if (!sid || !token || !number) throw new CallFailed("Twilio is not configured");
    const base = process.env.TWILIO_API_URL ?? "https://api.twilio.com";
    // A call is short: at most 15 minutes once connected, and 30 seconds to answer.
    const twiml = `<Response><Dial callerId="${xml(number)}" timeLimit="900" timeout="30"><Number>${xml(to)}</Number></Dial></Response>`;
    let res: Response;
    try {
      res = await fetch(`${base}/2010-04-01/Accounts/${encodeURIComponent(sid)}/Calls.json`, {
        method: "POST",
        headers: { authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`, "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ To: from, From: number, Twiml: twiml, Timeout: "30" }),
        signal: AbortSignal.timeout(10_000),
      });
    } catch (e) {
      throw new CallFailed(`Twilio unreachable: ${(e as Error).message}`);
    }
    const body = (await res.json().catch(() => ({}))) as { sid?: string; message?: string };
    if (!res.ok || !body.sid) throw new CallFailed(`Twilio ${res.status}: ${body.message ?? ""}`);
    return body.sid;
  }
}
