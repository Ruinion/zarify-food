"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Icon, type IconName } from "@zarify/icons/web";
import { latinDigits, LOCALES, LOCALE_NAMES, normalizePhone, type Locale, type LocalizedText } from "@zarify/shared";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Field } from "@/components/ui";
import { api, ApiError, tokenStore } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import type { User } from "@/lib/types";

const STEPS: { key: string; icon: IconName }[] = [
  { key: "fill", icon: "note-pencil" },
  { key: "check", icon: "seal-check" },
  { key: "live", icon: "storefront" },
];
/** The venue the partner web opens (see CurrentStoreProvider). */
const STORE_KEY = "zarify-web-store";

/**
 * A restaurant or shop signs up by itself: what it is, where, and the owner's phone. The owner then fills in the
 * rest of the application (details, documents, legal details, menu) on the partner web.
 */
export default function JoinPage() {
  const { t, error, loc, locale, setLocale } = useI18n();
  const { user, signIn } = useAuth();
  const router = useRouter();
  const qc = useQueryClient();
  const cities = useQuery({ queryKey: ["cities"], queryFn: () => api<{ id: string; name: LocalizedText }[]>("/cities") });
  const [f, setF] = useState({ type: "restaurant" as "restaurant" | "shop", name: "", cityId: "", ownerName: "" });
  const [step, setStep] = useState<"venue" | "phone" | "code">("venue");
  const [phone, setPhone] = useState("+");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const cityId = f.cityId || cities.data?.[0]?.id || "";

  /** Start the application as the signed-in user, then open it. */
  async function start() {
    const { id } = await api<{ id: string }>("/partner/applications", { body: { type: f.type, name: f.name.trim(), cityId, ownerName: f.ownerName.trim() || undefined } });
    // The account is now the venue's owner: read it again so the partner web lets it in.
    const me = await api<User>("/me");
    signIn(tokenStore.get()!, me);
    window.localStorage.setItem(STORE_KEY, id);
    await qc.invalidateQueries({ queryKey: ["partner"] });
    router.push("/partner/application");
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    const tel = normalizePhone(phone);
    try {
      if (step === "venue") {
        if (user) await start();
        else setStep("phone");
      } else if (step === "phone") {
        await api("/auth/otp/request", { body: { phone: tel, locale, platform: "web" } });
        setStep("code");
      } else {
        const r = await api<{ token: string; user: User }>("/auth/otp/verify", { body: { phone: tel, code } });
        signIn(r.token, r.user);
        await start();
      }
    } catch (e) {
      if (step === "phone" && e instanceof ApiError && e.code === "otp_too_soon") setStep("code");
      else setErr(error(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="join">
      <section className="join-intro">
        <div className="row">
          <div className="brand grow">
            Zarify<span>.</span>
          </div>
          <select aria-label={t("app.language")} value={locale} onChange={(e) => setLocale(e.target.value as Locale)}>
            {LOCALES.map((l) => (
              <option key={l} value={l}>
                {LOCALE_NAMES[l]}
              </option>
            ))}
          </select>
        </div>
        <h1>{t("join.title")}</h1>
        <p className="lead">{t("join.lead")}</p>
        <ol className="join-steps">
          {STEPS.map((s) => (
            <li key={s.key}>
              <Icon name={s.icon} size="1.5em" />
              <span>
                <strong>{t(`join.steps.${s.key}`)}</strong>
                <span className="small muted">{t(`join.steps.${s.key}Hint`)}</span>
              </span>
            </li>
          ))}
        </ol>
        <p className="small muted">{t("join.need")}</p>
      </section>
      <form className="card form" onSubmit={submit}>
        {step === "venue" ? (
          <>
            <h2>{t("join.form")}</h2>
            <div className="segmented" role="radiogroup" aria-label={t("join.type")}>
              {(["restaurant", "shop"] as const).map((k) => (
                <button key={k} type="button" role="radio" aria-checked={f.type === k} onClick={() => setF({ ...f, type: k })}>
                  <Icon name={k === "restaurant" ? "fork-knife" : "basket"} />
                  {t(`join.types.${k}`)}
                </button>
              ))}
            </div>
            <Field label={t("join.name")}>
              <input required minLength={2} maxLength={80} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
            </Field>
            <Field label={t("join.city")}>
              <select required value={cityId} onChange={(e) => setF({ ...f, cityId: e.target.value })}>
                {cities.data?.map((c) => (
                  <option key={c.id} value={c.id}>
                    {loc(c.name)}
                  </option>
                ))}
              </select>
            </Field>
            {!user?.name && (
              <Field label={t("join.owner")}>
                <input autoComplete="name" maxLength={60} required value={f.ownerName} onChange={(e) => setF({ ...f, ownerName: e.target.value })} />
              </Field>
            )}
            {user && <p className="small muted">{t("join.as", { phone: "⁦" + user.phone + "⁩" })}</p>}
          </>
        ) : step === "phone" ? (
          <>
            <h2>{t("join.phoneTitle")}</h2>
            <Field label={t("login.phone")} hint={t("join.phoneHint")}>
              <input type="tel" dir="ltr" autoComplete="tel" autoFocus required value={phone} onChange={(e) => setPhone(e.target.value)} />
            </Field>
          </>
        ) : (
          <>
            <p className="muted" style={{ margin: 0 }}>
              {t("login.codeSent", { phone: "⁦" + phone + "⁩" })}
            </p>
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
        <Button type="submit" busy={busy} disabled={step === "venue" && !cityId}>
          {step === "venue" ? (user ? t("join.start") : t("join.next")) : step === "phone" ? t("login.getCode") : t("join.start")}
        </Button>
        {step !== "venue" && (
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setStep(step === "code" ? "phone" : "venue");
              setCode("");
              setErr(null);
            }}
          >
            {t("app.back")}
          </Button>
        )}
        <p className="small muted" style={{ margin: 0, textAlign: "center" }}>
          {t("join.haveAccount")} <Link href="/login">{t("join.signIn")}</Link>
        </p>
      </form>
    </main>
  );
}
