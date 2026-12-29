"use client";

import Link from "next/link";
import { LOCALES, LOCALE_NAMES, type Locale } from "@zarify/shared";
import { Brand } from "@/components/brand";
import { useI18n } from "@/lib/i18n";
import type { LegalInfo } from "@/lib/legal";

export function SupportView({ info }: { info: LegalInfo }) {
  const { t, locale, setLocale } = useI18n();
  return (
    <main className="login">
      <div className="card form legal-card">
        <div className="row">
          <Brand className="brand grow" />
          <select aria-label={t("app.language")} value={locale} onChange={(e) => setLocale(e.target.value as Locale)}>
            {LOCALES.map((l) => <option key={l} value={l}>{LOCALE_NAMES[l]}</option>)}
          </select>
        </div>
        <h1>{t("legal.supportTitle")}</h1>
        <p style={{ margin: 0 }}>{t("legal.supportIntro")}</p>
        <ul style={{ margin: 0, paddingInlineStart: 18 }}>
          <li>{t("legal.supportApp")}</li>
          <li>{t("legal.supportReport")}</li>
          <li>{t("legal.supportEmail")} <a href={`mailto:${info.email}`} dir="ltr">{info.email}</a></li>
        </ul>
        <p className="small muted" style={{ margin: 0 }}>{t("legal.supportOperator", { operator: info.operator })}</p>
        <p className="small" style={{ margin: 0, textAlign: "center" }}>
          <Link href="/privacy">{t("legal.privacy")}</Link> · <Link href="/delete-account">{t("legal.deleteButton")}</Link>
        </p>
      </div>
    </main>
  );
}
