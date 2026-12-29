import { ForbiddenException, HttpException, HttpStatus, Injectable, Logger } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { createHash, createHmac, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { bad, notFound } from "../common/http";
import { PrismaService } from "../common/prisma.service";
import { CODE_LENGTH, fixedOtpCode, OtpProviderError, otpRoute, PreludeClient, readHistory, reviewOtpCode, verificationIdIn, type OtpDelivery, type OtpSignals } from "./otp";

const CODE_TTL_MS = 5 * 60_000;
const RESEND_AFTER_MS = 60_000;
/** Codes per phone number per 24 hours. */
const MAX_CODES_PER_DAY = 10;
/**
 * For the store review accounts, whose code costs nothing: several reviewers share a number, and one locked out would
 * reject the app. Still a limit, since each code allows MAX_ATTEMPTS guesses at the fixed code.
 */
const MAX_REVIEW_CODES_PER_DAY = 40;
const MAX_ATTEMPTS = 5;
/** Delivery is followed for this long after a code is sent; later reports change nothing for the user. */
const FOLLOW_MS = 24 * 3600_000;
/** Without a webhook, the apps' checks ask Prelude at most this often per code. */
const PULL_EVERY_MS = 10_000;

const providerDown = () => new HttpException({ code: "otp_provider_error" }, HttpStatus.SERVICE_UNAVAILABLE);

@Injectable()
export class AuthService {
  private readonly log = new Logger("OTP");

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly prelude: PreludeClient,
  ) {}

  private hash(phone: string, code: string): string {
    return createHmac("sha256", process.env.JWT_SECRET ?? "").update(`${phone}:${code}`).digest("hex");
  }

  private devCode(): string | undefined {
    return process.env.NODE_ENV === "production" ? undefined : process.env.OTP_DEV_CODE || undefined;
  }

  /**
   * Send a sign-in code. Answers with the channel it went out on when the provider says so
   * ("telegram", "whatsapp", "viber", "sms"…), so the app can tell the user where to look.
   */
  async requestCode(phone: string, signals: OtpSignals = {}): Promise<{ resendAfterSec: number; channel?: string; requestId?: string }> {
    const last = await this.prisma.otpCode.findFirst({ where: { phone }, orderBy: { createdAt: "desc" } });
    const wait = last ? last.createdAt.getTime() + RESEND_AFTER_MS - Date.now() : 0;
    if (wait > 0) throw new HttpException({ code: "otp_too_soon", resendAfterSec: Math.ceil(wait / 1000) }, HttpStatus.TOO_MANY_REQUESTS);
    const dev = this.devCode();
    const review = dev ? undefined : await this.reviewCode(phone);
    // The daily cap limits what codes cost; development codes send nothing.
    if (!dev) {
      const today = await this.prisma.otpCode.count({ where: { phone, createdAt: { gt: new Date(Date.now() - 24 * 3600_000) } } });
      if (today >= (review ? MAX_REVIEW_CODES_PER_DAY : MAX_CODES_PER_DAY)) throw new HttpException({ code: "otp_daily_limit" }, HttpStatus.TOO_MANY_REQUESTS);
    }
    const expiresAt = new Date(Date.now() + CODE_TTL_MS);
    const route = dev || review ? "log" : otpRoute(phone);

    if (route === "off") {
      this.log.warn(`no code provider for ${phone.slice(0, 4)}…: set OTP_PROVIDER / OTP_PROVIDER_RU`);
      throw new HttpException({ code: "otp_unavailable" }, HttpStatus.SERVICE_UNAVAILABLE);
    }

    if (route === "prelude") {
      const existingUser = !!(await this.prisma.user.findUnique({ where: { phone }, select: { id: true } }));
      let r;
      try {
        r = await this.prelude.start(phone, { ...signals, existingUser }, randomUUID());
      } catch (e) {
        if (e instanceof OtpProviderError) throw providerDown();
        throw e;
      }
      if (!r.ok) {
        if (r.reason === "phone_invalid") throw bad("phone_invalid");
        if (r.reason === "too_many") throw new HttpException({ code: "rate_limited" }, HttpStatus.TOO_MANY_REQUESTS);
        throw bad("otp_blocked");
      }
      // Only codes that went out count towards the resend wait and the daily cap.
      const row = await this.prisma.otpCode.create({ data: { phone, provider: "prelude", externalId: r.id, channel: r.channel, expiresAt, delivery: "pending" } });
      // `requestId` lets the app ask whether the message arrived (GET auth/otp/:requestId).
      return { resendAfterSec: RESEND_AFTER_MS / 1000, ...(r.channel ? { channel: r.channel } : {}), requestId: row.id };
    }

    // "log": the API makes the code (the fixed development code when OTP_DEV_CODE is set, a store review
    // account's OTP_REVIEW_CODE, the operator's OTP_FIXED_CODE in production before Prelude).
    const fixed = dev ? undefined : (review ?? fixedOtpCode(phone));
    const code = dev ?? fixed ?? String(randomInt(0, 10 ** CODE_LENGTH)).padStart(CODE_LENGTH, "0");
    await this.prisma.otpCode.create({ data: { phone, provider: "local", codeHash: this.hash(phone, code), expiresAt } });
    this.log.log(review ? `to ${phone}: store review account, OTP_REVIEW_CODE` : fixed ? `to ${phone}: Shaeen Adolt: the fixed code (OTP_FIXED_CODE)` : `to ${phone}: Shaeen Adolt: ${code}`);
    return { resendAfterSec: RESEND_AFTER_MS / 1000 };
  }

  /** A store review number's fixed code, never for an admin's number. */
  private async reviewCode(phone: string): Promise<string | undefined> {
    const code = reviewOtpCode(phone);
    if (!code) return undefined;
    const user = await this.prisma.user.findUnique({ where: { phone }, select: { role: true } });
    return user?.role === "admin" ? undefined : code;
  }

  async verifyCode(phone: string, code: string) {
    const otp = await this.prisma.otpCode.findFirst({
      where: { phone, consumedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
    });
    // The try is counted before the code is checked, by the database, so guesses sent at once cannot outrun the limit.
    const tried = otp && (await this.prisma.otpCode.updateManyAndReturn({ where: { id: otp.id, consumedAt: null, attempts: { lt: MAX_ATTEMPTS } }, data: { attempts: { increment: 1 } } }))[0];
    if (!otp || !tried) throw bad("otp_expired");

    let result: "success" | "failure" | "expired";
    if (otp.provider === "prelude") {
      try {
        result = await this.prelude.check(phone, code);
      } catch (e) {
        // Not checked, so not a try.
        await this.prisma.otpCode.update({ where: { id: otp.id }, data: { attempts: { decrement: 1 } } });
        if (e instanceof OtpProviderError) throw providerDown();
        throw e;
      }
    } else {
      const ok = !!otp.codeHash && timingSafeEqual(Buffer.from(otp.codeHash, "hex"), Buffer.from(this.hash(phone, code), "hex"));
      result = ok ? "success" : "failure";
    }

    if (result === "expired") {
      await this.prisma.otpCode.update({ where: { id: otp.id }, data: { consumedAt: new Date() } });
      throw bad("otp_expired");
    }
    if (result === "failure") throw bad("otp_invalid", { attemptsLeft: MAX_ATTEMPTS - tried.attempts });
    // Used once; every earlier code of this phone ends with it.
    const { count } = await this.prisma.otpCode.updateMany({ where: { id: otp.id, consumedAt: null }, data: { consumedAt: new Date() } });
    if (!count) throw bad("otp_expired");
    await this.prisma.otpCode.updateMany({ where: { phone, consumedAt: null }, data: { expiresAt: new Date() } });
    const user = await this.prisma.user.upsert({ where: { phone }, create: { phone }, update: {} });
    if (user.blocked) throw bad("user_blocked");
    const token = await this.jwt.signAsync({ sub: user.id });
    return { token, user, isNew: !user.name };
  }

  // ---------- delivery reports (Prelude) ----------

  private readonly syncing = new Map<string, Promise<void>>();
  private readonly again = new Set<string>();

  /**
   * Prelude's webhook: an event about one of our verifications (created, a message sent, its delivery changed).
   * Only the verification id is taken from it; what happened is read from Prelude's own history with our key,
   * so a forged event can at most make us look again. The callback URL carries PRELUDE_WEBHOOK_TOKEN.
   */
  async preludeEvent(token: string | undefined, body: unknown): Promise<{ ok: true; matched: boolean }> {
    const want = process.env.PRELUDE_WEBHOOK_TOKEN;
    if (!want) throw notFound();
    const digest = (v: string) => createHash("sha256").update(v).digest();
    // A plain 403: the caller is Prelude, not a person reading a translated message.
    if (!token || !timingSafeEqual(digest(token), digest(want))) throw new ForbiddenException();
    const id = verificationIdIn(body);
    if (!id) return { ok: true, matched: false };
    const otp = await this.prisma.otpCode.findFirst({ where: { externalId: id, provider: "prelude", createdAt: { gt: new Date(Date.now() - FOLLOW_MS) } }, orderBy: { createdAt: "desc" }, select: { id: true } });
    if (!otp) return { ok: true, matched: false };
    await this.sync(otp.id, id);
    return { ok: true, matched: true };
  }

  /** Read the verification's history from Prelude and keep its delivery. Events in a burst share one read, plus one after it. */
  private sync(rowId: string, externalId: string): Promise<void> {
    const running = this.syncing.get(rowId);
    if (running) {
      this.again.add(rowId);
      return running;
    }
    const run = (async () => {
      do {
        this.again.delete(rowId);
        try {
          const info = readHistory(await this.prelude.history(externalId));
          await this.prisma.otpCode.update({
            where: { id: rowId },
            data: {
              ...(info.delivery ? { delivery: info.delivery } : {}),
              ...(info.deliveredAt ? { deliveredAt: info.deliveredAt } : {}),
              ...(info.channel ? { channel: info.channel } : {}),
              sends: info.sends,
              outcome: info.outcome,
              cost: info.cost,
              costCurrency: info.costCurrency,
              syncedAt: new Date(),
            },
          });
        } catch (e) {
          // Prelude down: the next event, or the app's next check, tries again.
          if (!(e instanceof OtpProviderError)) throw e;
          await this.prisma.otpCode.update({ where: { id: rowId }, data: { syncedAt: new Date() } });
        }
      } while (this.again.has(rowId));
    })().finally(() => this.syncing.delete(rowId));
    this.syncing.set(rowId, run);
    return run;
  }

  /**
   * Whether a code sent through Prelude reached the phone, and on which channel, for the sign-in screen.
   * Without webhooks (or before the first one) it asks Prelude itself, at most every 10 seconds per code.
   */
  async codeDelivery(requestId: string): Promise<{ delivery: OtpDelivery; channel?: string }> {
    let row = await this.prisma.otpCode.findFirst({ where: { id: requestId, provider: "prelude", createdAt: { gt: new Date(Date.now() - FOLLOW_MS) } } });
    if (!row) throw notFound();
    const settled = row.delivery === "delivered" || row.consumedAt;
    if (!settled && row.externalId && (!row.syncedAt || Date.now() - row.syncedAt.getTime() > PULL_EVERY_MS)) {
      await this.sync(row.id, row.externalId);
      row = (await this.prisma.otpCode.findUnique({ where: { id: row.id } }))!;
    }
    const delivery: OtpDelivery = row.delivery === "delivered" || row.consumedAt ? "delivered" : row.delivery === "undeliverable" ? "undeliverable" : "pending";
    return { delivery, ...(row.channel ? { channel: row.channel } : {}) };
  }
}
