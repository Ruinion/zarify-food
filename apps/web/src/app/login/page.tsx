"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { latinDigits, LOCALES, LOCALE_NAMES, normalizePhone, type Locale } from "@zarify/shared";
import { type StaffInvite, StaffInvites, useStaffInvites } from "@/components/staff-invites";
import { Button, Field } from "@/components/ui";
import { api, ApiError, tokenStore } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useCodeDelivery } from "@/lib/code-delivery";
import { useI18n } from "@/lib/i18n";
import type { User } from "@/lib/types";
import { Brand } from "@/components/brand";

/** Where the code went, as the API says (the provider picks Telegram, WhatsApp, Viber or SMS). */
const VIA = { telegram: "login.viaTelegram", whatsapp: "login.viaWhatsapp", viber: "login.viaViber", sms: "login.viaSms", rcs: "login.viaSms" } as const;

export default function LoginPage() {
  const { t, error, locale, setLocale } = useI18n();
  const { user, signIn, signOut } = useAuth();
  // A customer has nothing to do here, unless a venue has invited them to its staff.
  const invites = useStaffInvites();
  const invited = user?.role === "customer" && !!invites.data?.length;
  const router = useRouter();
  const [phone, setPhone] = useState("+");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [channel, setChannel] = useState<string | undefined>();
  const [requestId, setRequestId] = useState<string | undefined>();
  // Prelude's delivery reports: the channel it ended up on, or that the code could not be delivered.
  const delivery = useCodeDelivery(step === "code" ? requestId : undefined);
  const via = delivery?.channel ?? channel;

  useEffect(() => {
    if (user?.role === "admin") router.replace("/admin");
    else if (user?.role === "store_staff") router.replace("/partner");
  }, [user, router]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      if (step === "phone") {
        const r = await api<{ channel?: string; requestId?: string }>("/auth/otp/request", { body: { phone: normalizePhone(phone), locale, platform: "web" } });
        setChannel(r.channel);
        setRequestId(r.requestId);
        setStep("code");
      } else {
        const r = await api<{ token: string; user: User }>("/auth/otp/verify", { body: { phone: normalizePhone(phone), code } });
        tokenStore.set(r.token);
        const allowed = r.user.role === "admin" || r.user.role === "store_staff" || (r.user.role === "customer" && !!(await api<StaffInvite[]>("/me/staff-invites")).length);
        if (!allowed) {
          signOut();
          setErr(t("login.notAdmin"));
          return;
        }
        signIn(r.token, r.user);
      }
    } catch (e) {
      // A code was already sent within the last minute: go on and let the user type it.
      if (step === "phone" && e instanceof ApiError && e.code === "otp_too_soon") setStep("code");
      else setErr(error(e));
    } finally {
      setBusy(false);
    }
  }

  if (invited)
    return (
      <main className="login">
        <div className="stack">
          <StaffInvites />
          <Button variant="ghost" onClick={signOut}>
            {t("nav.logout")}
          </Button>
        </div>
      </main>
    );
  return (
    <main className="login">
      <form className="card form" onSubmit={submit}>
        <div className="row">
          <Brand className="brand grow" />
          <select aria-label={t("app.language")} value={locale} onChange={(e) => setLocale(e.target.value as Locale)}>
            {LOCALES.map((l) => (
              <option key={l} value={l}>
                {LOCALE_NAMES[l]}
              </option>
            ))}
          </select>
        </div>
        <h1>{t("login.title")}</h1>
        {step === "phone" ? (
          <Field label={t("login.phone")} hint={t("login.phoneHint")}>
            <input type="tel" dir="ltr" autoComplete="tel" autoFocus required value={phone} onChange={(e) => setPhone(e.target.value)} />
          </Field>
        ) : (
          <>
            <p className="muted" style={{ margin: 0 }}>
              {t("login.codeSent", { phone: "⁦" + phone + "⁩" })}
            </p>
            {delivery?.delivery === "undeliverable" ? (
              <p className="form-error" role="alert">
                {t("login.undelivered")}
              </p>
            ) : (
              via && via in VIA && <p style={{ margin: 0 }}>{t(VIA[via as keyof typeof VIA])}</p>
            )}
            <Field label={t("login.code")}>
              <input inputMode="numeric" dir="ltr" autoComplete="one-time-code" autoFocus required maxLength={6} value={code} onChange={(e) => setCode(latinDigits(e.target.value).replace(/\D/g, ""))} />
            </Field>
          </>
        )}
        {err && (
          <p className="form-error" role="alert">
            {err}
          </p>
        )}
        <Button type="submit" busy={busy}>
          {step === "phone" ? t("login.getCode") : t("login.signIn")}
        </Button>
        {step === "code" && (
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setStep("phone");
              setCode("");
              setErr(null);
            }}
          >
            {t("login.changePhone")}
          </Button>
        )}
        <p className="small muted" style={{ margin: 0, textAlign: "center" }}>
          {t("login.partnerQ")} <Link href="/join">{t("join.cta")}</Link>
        </p>
        <p className="small muted" style={{ margin: 0, textAlign: "center" }}>
          <Link href="/privacy">{t("legal.privacy")}</Link>
        </p>
      </form>
    </main>
  );
}
