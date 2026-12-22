"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { latinDigits, LOCALES, LOCALE_NAMES, normalizePhone, type Locale } from "@zarify/shared";
import { Brand } from "@/components/brand";
import { Button, Field } from "@/components/ui";
import { api, ApiError, API_URL } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import type { LegalInfo } from "@/lib/legal";

type Step = "phone" | "code" | "confirm" | "done";

/**
 * Phone → code → confirm → DELETE /me. The token from the code is used for that one request and kept
 * nowhere, so this page never signs anyone in to the panel.
 */
export function DeleteFlow({ info }: { info: LegalInfo }) {
  const { t, error, locale, setLocale } = useI18n();
  const [step, setStep] = useState<Step>("phone");
  const [phone, setPhone] = useState("+");
  const [code, setCode] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const clean = normalizePhone(phone);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      if (step === "phone") {
        await api("/auth/otp/request", { body: { phone: clean, locale, platform: "web" } });
        setStep("code");
      } else if (step === "code") {
        const r = await api<{ token: string }>("/auth/otp/verify", { body: { phone: clean, code } });
        setToken(r.token);
        setStep("confirm");
      } else if (step === "confirm" && token) {
        const res = await fetch(`${API_URL}/me`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } }).catch(() => null);
        const body = res ? await res.json().catch(() => ({})) : {};
        if (!res?.ok) throw new ApiError(res?.status ?? 0, body.code ?? (res ? "generic" : "network"), body);
        setToken(null);
        setStep("done");
      }
    } catch (e) {
      if (step === "phone" && e instanceof ApiError && e.code === "otp_too_soon") setStep("code");
      else setErr(error(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login">
      <form className="card form legal-card" onSubmit={submit}>
        <div className="row">
          <Brand className="brand grow" />
          <select aria-label={t("app.language")} value={locale} onChange={(e) => setLocale(e.target.value as Locale)}>
            {LOCALES.map((l) => <option key={l} value={l}>{LOCALE_NAMES[l]}</option>)}
          </select>
        </div>
        <h1>{t("legal.deleteTitle")}</h1>
        {step === "done" ? (
          <p role="status">{t("legal.deleted")}</p>
        ) : (
          <>
            <p style={{ margin: 0 }}>{t("legal.deleteIntro")}</p>
            <ul style={{ margin: 0, paddingInlineStart: 18 }}>
              <li>{t("legal.deleteWhat")}</li>
              <li>{t("legal.deleteKept")}</li>
            </ul>
            <p className="muted" style={{ margin: 0 }}>{t("legal.deleteSteps")}</p>
            {step === "phone" && (
              <Field label={t("login.phone")} hint={t("login.phoneHint")}>
                <input type="tel" dir="ltr" autoComplete="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} />
              </Field>
            )}
            {step === "code" && (
              <>
                <p className="muted" style={{ margin: 0 }}>{t("login.codeSent", { phone: "⁦" + clean + "⁩" })}</p>
                <Field label={t("login.code")}>
                  <input inputMode="numeric" dir="ltr" autoComplete="one-time-code" autoFocus required maxLength={6} value={code} onChange={(e) => setCode(latinDigits(e.target.value).replace(/\D/g, ""))} />
                </Field>
              </>
            )}
            {step === "confirm" && <p className="form-error" style={{ fontSize: 15 }}>{t("legal.deleteConfirm", { phone: "⁦" + clean + "⁩" })}</p>}
            {err && <p className="form-error" role="alert">{err}</p>}
            <Button type="submit" busy={busy} variant={step === "confirm" ? "danger" : undefined}>
              {step === "phone" ? t("login.getCode") : step === "code" ? t("login.signIn") : t("legal.deleteButton")}
            </Button>
          </>
        )}
        <p className="small muted" style={{ margin: 0 }}>{t("legal.help", { email: info.email })}</p>
        <p className="small" style={{ margin: 0, textAlign: "center" }}><Link href="/privacy">{t("legal.privacy")}</Link></p>
      </form>
    </main>
  );
}
