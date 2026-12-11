import { HttpException, HttpStatus, Injectable, Logger } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { createHmac, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { bad } from "../common/http";
import { PrismaService } from "../common/prisma.service";
import { CODE_LENGTH, OtpProviderError, otpRoute, PreludeClient, type OtpSignals } from "./otp";

const CODE_TTL_MS = 5 * 60_000;
const RESEND_AFTER_MS = 60_000;
/** Codes per phone number per 24 hours. */
const MAX_CODES_PER_DAY = 10;
const MAX_ATTEMPTS = 5;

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
  async requestCode(phone: string, signals: OtpSignals = {}): Promise<{ resendAfterSec: number; channel?: string }> {
    const last = await this.prisma.otpCode.findFirst({ where: { phone }, orderBy: { createdAt: "desc" } });
    if (last && Date.now() - last.createdAt.getTime() < RESEND_AFTER_MS) {
      throw new HttpException({ code: "otp_too_soon" }, HttpStatus.TOO_MANY_REQUESTS);
    }
    const dev = this.devCode();
    // The daily cap limits what codes cost; development codes send nothing.
    if (!dev) {
      const today = await this.prisma.otpCode.count({ where: { phone, createdAt: { gt: new Date(Date.now() - 24 * 3600_000) } } });
      if (today >= MAX_CODES_PER_DAY) throw new HttpException({ code: "otp_daily_limit" }, HttpStatus.TOO_MANY_REQUESTS);
    }
    const expiresAt = new Date(Date.now() + CODE_TTL_MS);
    const route = dev ? "log" : otpRoute(phone);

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
      await this.prisma.otpCode.create({ data: { phone, provider: "prelude", externalId: r.id, channel: r.channel, expiresAt } });
      return { resendAfterSec: RESEND_AFTER_MS / 1000, ...(r.channel ? { channel: r.channel } : {}) };
    }

    // "log": the API makes the code (the fixed development code when OTP_DEV_CODE is set).
    const code = dev ?? String(randomInt(0, 10 ** CODE_LENGTH)).padStart(CODE_LENGTH, "0");
    await this.prisma.otpCode.create({ data: { phone, provider: "local", codeHash: this.hash(phone, code), expiresAt } });
    this.log.log(`to ${phone}: Zarify Food: ${code}`);
    return { resendAfterSec: RESEND_AFTER_MS / 1000 };
  }

  async verifyCode(phone: string, code: string) {
    const otp = await this.prisma.otpCode.findFirst({
      where: { phone, consumedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
    });
    if (!otp || otp.attempts >= MAX_ATTEMPTS) throw bad("otp_expired");

    let result: "success" | "failure" | "expired";
    if (otp.provider === "prelude") {
      try {
        result = await this.prelude.check(phone, code);
      } catch (e) {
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
    if (result === "failure") {
      await this.prisma.otpCode.update({ where: { id: otp.id }, data: { attempts: { increment: 1 } } });
      throw bad("otp_invalid", { attemptsLeft: MAX_ATTEMPTS - otp.attempts - 1 });
    }
    await this.prisma.otpCode.update({ where: { id: otp.id }, data: { consumedAt: new Date() } });
    const user = await this.prisma.user.upsert({ where: { phone }, create: { phone }, update: {} });
    if (user.blocked) throw bad("user_blocked");
    const token = await this.jwt.signAsync({ sub: user.id });
    return { token, user, isNew: !user.name };
  }
}
