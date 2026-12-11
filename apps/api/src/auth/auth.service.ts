import { HttpException, HttpStatus, Injectable } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { bad } from "../common/http";
import { PrismaService } from "../common/prisma.service";
import { SmsSender } from "./sms";

const CODE_TTL_MS = 5 * 60_000;
const RESEND_AFTER_MS = 60_000;
/** SMS codes per phone number per 24 hours. */
const MAX_CODES_PER_DAY = 10;
const MAX_ATTEMPTS = 5;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly sms: SmsSender,
  ) {}

  private hash(phone: string, code: string): string {
    return createHmac("sha256", process.env.JWT_SECRET ?? "").update(`${phone}:${code}`).digest("hex");
  }

  private devCode(): string | undefined {
    return process.env.NODE_ENV === "production" ? undefined : process.env.OTP_DEV_CODE || undefined;
  }

  async requestCode(phone: string): Promise<{ resendAfterSec: number }> {
    const last = await this.prisma.otpCode.findFirst({ where: { phone }, orderBy: { createdAt: "desc" } });
    if (last && Date.now() - last.createdAt.getTime() < RESEND_AFTER_MS) {
      throw new HttpException({ code: "otp_too_soon" }, HttpStatus.TOO_MANY_REQUESTS);
    }
    const dev = this.devCode();
    // The daily cap limits SMS costs; development codes send no SMS.
    if (!dev) {
      const today = await this.prisma.otpCode.count({ where: { phone, createdAt: { gt: new Date(Date.now() - 24 * 3600_000) } } });
      if (today >= MAX_CODES_PER_DAY) throw new HttpException({ code: "otp_daily_limit" }, HttpStatus.TOO_MANY_REQUESTS);
    }
    const code = dev ?? String(randomInt(0, 10_000)).padStart(4, "0");
    await this.prisma.otpCode.create({
      data: { phone, codeHash: this.hash(phone, code), expiresAt: new Date(Date.now() + CODE_TTL_MS) },
    });
    await this.sms.send(phone, `Zarify Food: ${code}`);
    return { resendAfterSec: RESEND_AFTER_MS / 1000 };
  }

  async verifyCode(phone: string, code: string) {
    const otp = await this.prisma.otpCode.findFirst({
      where: { phone, consumedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
    });
    if (!otp || otp.attempts >= MAX_ATTEMPTS) throw bad("otp_expired");
    const ok = timingSafeEqual(Buffer.from(otp.codeHash, "hex"), Buffer.from(this.hash(phone, code), "hex"));
    if (!ok) {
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
