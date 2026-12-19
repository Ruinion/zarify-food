"use client";

import Link from "next/link";
import { LOCALE_NAMES } from "@zarify/shared";
import { Brand } from "@/components/brand";
import { useI18n } from "@/lib/i18n";
import { fill, type LegalInfo } from "@/lib/legal";
import { POLICY } from "@/legal/privacy";

/** The privacy policy in Russian or English (other languages read the English text, and are told so). */
export function PolicyView({ info }: { info: LegalInfo }) {
  const { locale, setLocale, t } = useI18n();
  const lang = locale === "ru" ? "ru" : "en";
  const p = POLICY[lang];
  const f = (s: string) => fill(s, info);
  return (
    <main className="legal" dir="ltr" lang={lang}>
      <header className="row">
        <Brand className="brand grow" />
        <nav className="row" style={{ gap: 8 }}>
          <button type="button" className={`chip${lang === "en" ? " on" : ""}`} onClick={() => setLocale("en")}>{LOCALE_NAMES.en}</button>
          <button type="button" className={`chip${lang === "ru" ? " on" : ""}`} onClick={() => setLocale("ru")}>{LOCALE_NAMES.ru}</button>
        </nav>
      </header>
      {locale !== lang && <p className="note">{t("legal.otherLang")}</p>}
      <h1>{p.heading}</h1>
      <p className="muted">{p.updated}</p>
      {p.intro.map((x) => <p key={x}>{f(x)}</p>)}
      {p.sections.map((s) => (
        <section key={s.h}>
          <h2>{s.h}</h2>
          {s.list && <ul>{s.list.map((x) => <li key={x}>{f(x)}</li>)}</ul>}
          {s.p?.map((x) => <p key={x}>{f(x)}</p>)}
        </section>
      ))}
      <p><Link href="/delete-account">{p.deleteLink}</Link></p>
    </main>
  );
}
