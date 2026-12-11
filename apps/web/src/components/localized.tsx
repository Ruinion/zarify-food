"use client";

import { useState } from "react";
import { isRtl, LOCALE_NAMES, LOCALES, type Locale } from "@zarify/shared";
import { useI18n } from "@/lib/i18n";

export type LocalizedDraft = Record<Locale, string>;
export const emptyDraft = (): LocalizedDraft => Object.fromEntries(LOCALES.map((l) => [l, ""])) as LocalizedDraft;
export const toDraft = (t: Partial<Record<Locale, string>> | null | undefined): LocalizedDraft => ({ ...emptyDraft(), ...(t ?? {}) });
/** Draft → API value: empty languages dropped; null when Russian (required) is empty too. */
export const fromDraft = (d: LocalizedDraft) => {
  const out = Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v));
  return out.ru ? (out as { ru: string }) : null;
};

interface FieldDef {
  key: string;
  label: string;
  hint?: string;
  required?: boolean;
  multiline?: boolean;
}

/** Several texts edited per language with one row of language tabs; Russian is the fallback. */
export function LocalizedFields({ fields, values, onChange }: { fields: FieldDef[]; values: Record<string, LocalizedDraft>; onChange: (key: string, v: LocalizedDraft) => void }) {
  const { t, locale } = useI18n();
  const [lang, setLang] = useState<Locale>(locale);
  const filled = (l: Locale) => fields.some((f) => values[f.key]?.[l]?.trim());
  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="lang-tabs" role="group">
        {LOCALES.map((l) => (
          <button key={l} type="button" aria-pressed={lang === l} onClick={() => setLang(l)}>
            {LOCALE_NAMES[l]}
            {filled(l) && <span className="dot" />}
          </button>
        ))}
      </div>
      {fields.map((f) => {
        const v = values[f.key] ?? emptyDraft();
        const props = {
          dir: isRtl(lang) ? "rtl" : "ltr",
          value: v[lang],
          required: f.required && lang === "ru",
          // The Russian text is a hint for an empty field only: it is never shown over a filled one.
          placeholder: lang !== "ru" && v.ru && !v[lang] ? v.ru : undefined,
          onChange: (e: { target: { value: string } }) => onChange(f.key, { ...v, [lang]: e.target.value }),
        } as const;
        return (
          <label key={f.key} className="field">
            <span className="field-label">
              {f.label}{" "}
              <span className="muted small" style={{ fontWeight: 400 }}>
                ({LOCALE_NAMES[lang]}
                {f.required && lang === "ru" ? `, ${t("partner.menu.required")}` : ""})
              </span>
            </span>
            {f.multiline ? <textarea rows={3} {...props} /> : <input {...props} />}
            {f.hint && <span className="field-hint">{f.hint}</span>}
          </label>
        );
      })}
    </div>
  );
}
