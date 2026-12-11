"use client";

import { useMutation } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Icon } from "@zarify/icons/web";
import { isRtl, LOCALE_NAMES, LOCALES, MAX_GROUP_OPTIONS, MAX_OPTION_GROUPS, validOptionGroup, type Locale, type LocalizedText } from "@zarify/shared";
import { fromDraft, toDraft, type LocalizedDraft } from "@/components/localized";
import { Button, Dialog, MoneyInput, Switch } from "@/components/ui";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useCurrentStore } from "@/lib/partner";
import type { MenuItem, MenuOptionGroup, OrderItemOption } from "@/lib/types";

/** "Large, cheese": the options chosen on an order line. */
export function optionsLabel(options: OrderItemOption[] | undefined, loc: (t: LocalizedText) => string): string {
  return (options ?? []).map((o) => loc(o.name)).join(", ");
}

/** How many options the customer picks in a group, in words. */
export function useOptionRule() {
  const { t } = useI18n();
  return (g: { min: number; max: number }) =>
    g.min === g.max ? t("partner.menu.options.rule.exactly", { n: g.min }) : g.min === 0 ? t("partner.menu.options.rule.upTo", { n: g.max }) : t("partner.menu.options.rule.range", { min: g.min, max: g.max });
}

type OptionDraft = { key: string; id?: string; name: LocalizedDraft; price: number | ""; available: boolean };
type GroupDraft = { key: string; id?: string; name: LocalizedDraft; min: number; max: number; options: OptionDraft[] };

let seq = 0;
const newKey = () => `new-${++seq}`;
const newOption = (): OptionDraft => ({ key: newKey(), name: toDraft(null), price: 0, available: true });
const newGroup = (): GroupDraft => ({ key: newKey(), name: toDraft(null), min: 0, max: 1, options: [newOption()] });
const toGroupDraft = (g: MenuOptionGroup): GroupDraft => ({
  key: g.id,
  id: g.id,
  name: toDraft(g.name),
  min: g.min,
  max: g.max,
  options: g.options.map((o) => ({ key: o.id, id: o.id, name: toDraft(o.name), price: o.price, available: o.available })),
});

/** A dish's sizes and extras: groups of options with their limits and extra charges, saved all at once. */
export function OptionsDialog({ item, onClose, onDone }: { item: MenuItem; onClose: () => void; onDone: (msg: string) => void }) {
  const { t, error, loc, locale } = useI18n();
  const { store } = useCurrentStore();
  const rule = useOptionRule();
  const [lang, setLang] = useState<Locale>(locale);
  const [groups, setGroups] = useState<GroupDraft[]>(() => (item.optionGroups ?? []).map(toGroupDraft));
  const [missing, setMissing] = useState(false);
  const save = useMutation({
    mutationFn: () =>
      api(`/partner/stores/${store.id}/items/${item.id}/options`, {
        method: "PUT",
        body: {
          groups: groups.map((g) => ({
            id: g.id,
            name: fromDraft(g.name),
            min: g.min,
            max: g.max,
            options: g.options.map((o) => ({ id: o.id, name: fromDraft(o.name), price: o.price === "" ? 0 : o.price, available: o.available })),
          })),
        },
      }),
    onSuccess: () => onDone(t("partner.menu.saved")),
  });

  const setGroup = (gi: number, patch: Partial<GroupDraft>) => setGroups((gs) => gs.map((g, i) => (i === gi ? { ...g, ...patch } : g)));
  const setOption = (gi: number, oi: number, patch: Partial<OptionDraft>) =>
    setGroups((gs) => gs.map((g, i) => (i === gi ? { ...g, options: g.options.map((o, j) => (j === oi ? { ...o, ...patch } : o)) } : g)));
  const moveGroup = (from: number, to: number) =>
    setGroups((gs) => {
      const next = [...gs];
      [next[from], next[to]] = [next[to]!, next[from]!];
      return next;
    });
  // The Russian text is the fallback, so every name needs one.
  const ruMissing = groups.some((g) => !g.name.ru.trim() || g.options.some((o) => !o.name.ru.trim()));
  const valid = groups.every(validOptionGroup);
  const field = (value: LocalizedDraft, label: string, onChange: (v: LocalizedDraft) => void) => (
    <input
      className="grow"
      dir={isRtl(lang) ? "rtl" : "ltr"}
      aria-label={`${label} (${LOCALE_NAMES[lang]})`}
      value={value[lang]}
      placeholder={lang !== "ru" && value.ru && !value[lang] ? value.ru : label}
      maxLength={200}
      onChange={(e) => onChange({ ...value, [lang]: e.target.value })}
    />
  );

  function submit(e: FormEvent) {
    e.preventDefault();
    if (ruMissing) {
      setLang("ru");
      setMissing(true);
      return;
    }
    save.mutate();
  }

  return (
    <Dialog open onClose={onClose} className="wide" title={`${t("partner.menu.options.title")}: ${loc(item.name)}`}>
      <form className="form" onSubmit={submit}>
        <p className="muted small" style={{ margin: 0 }}>
          {t("partner.menu.options.hint")}
        </p>
        <div className="lang-tabs" role="group">
          {LOCALES.map((l) => (
            <button key={l} type="button" aria-pressed={lang === l} onClick={() => setLang(l)}>
              {LOCALE_NAMES[l]}
            </button>
          ))}
        </div>
        {!groups.length && <p className="muted">{t("partner.menu.options.empty")}</p>}
        {groups.map((g, gi) => {
          const ok = validOptionGroup(g);
          const groupName = loc(fromDraft(g.name)) || t("partner.menu.options.group");
          return (
            <fieldset key={g.key} className="opt-group">
              <div className="row opt-head">
                {field(g.name, t("partner.menu.options.group"), (name) => setGroup(gi, { name }))}
                <label className="opt-num">
                  {t("partner.menu.options.min")}
                  <input type="number" min={0} max={g.options.length} value={g.min} onChange={(e) => setGroup(gi, { min: Math.max(0, Math.round(Number(e.target.value) || 0)) })} />
                </label>
                <label className="opt-num">
                  {t("partner.menu.options.max")}
                  <input type="number" min={1} max={g.options.length} value={g.max} onChange={(e) => setGroup(gi, { max: Math.max(1, Math.round(Number(e.target.value) || 1)) })} />
                </label>
                <button type="button" className="icon-btn" aria-label={`${groupName}: ${t("partner.menu.moveUp")}`} disabled={gi === 0} onClick={() => moveGroup(gi, gi - 1)}>
                  <Icon name="arrow-up" />
                </button>
                <button type="button" className="icon-btn" aria-label={`${groupName}: ${t("partner.menu.moveDown")}`} disabled={gi === groups.length - 1} onClick={() => moveGroup(gi, gi + 1)}>
                  <Icon name="arrow-down" />
                </button>
                <button type="button" className="icon-btn" aria-label={`${groupName}: ${t("partner.menu.options.removeGroup")}`} onClick={() => setGroups((gs) => gs.filter((_, i) => i !== gi))}>
                  <Icon name="trash" />
                </button>
              </div>
              <p className={`small ${ok ? "muted" : "form-error"}`} style={{ margin: 0 }}>
                {ok ? rule(g) : t("errors.option_group_invalid")}
              </p>
              {g.options.map((o, oi) => {
                const optionName = loc(fromDraft(o.name)) || t("partner.menu.options.option");
                return (
                  <div key={o.key} className={`row opt-row ${o.available ? "" : "off"}`}>
                    {field(o.name, t("partner.menu.options.option"), (name) => setOption(gi, oi, { name }))}
                    <span className="opt-price">
                      <span aria-hidden>+</span>
                      <MoneyInput aria-label={`${optionName}: ${t("partner.menu.options.price")}, ${store.currency}`} value={o.price} onChange={(price) => setOption(gi, oi, { price })} />
                    </span>
                    <Switch label={`${optionName}: ${t("partner.menu.available")}`} checked={o.available} onChange={(available) => setOption(gi, oi, { available })} />
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`${optionName}: ${t("partner.menu.options.removeOption")}`}
                      disabled={g.options.length === 1}
                      onClick={() => setGroup(gi, { options: g.options.filter((_, j) => j !== oi) })}
                    >
                      <Icon name="trash" />
                    </button>
                  </div>
                );
              })}
              <div>
                <Button type="button" variant="ghost" disabled={g.options.length >= MAX_GROUP_OPTIONS} onClick={() => setGroup(gi, { options: [...g.options, newOption()] })}>
                  + {t("partner.menu.options.addOption")}
                </Button>
              </div>
            </fieldset>
          );
        })}
        <div>
          <Button type="button" variant="secondary" disabled={groups.length >= MAX_OPTION_GROUPS} onClick={() => setGroups((gs) => [...gs, newGroup()])}>
            + {t("partner.menu.options.addGroup")}
          </Button>
        </div>
        {missing && ruMissing && <p className="form-error">{t("partner.menu.options.nameRequired")}</p>}
        {save.error && <p className="form-error">{error(save.error)}</p>}
        <div className="dialog-foot">
          <span className="grow" />
          <Button type="button" variant="secondary" onClick={onClose}>
            {t("app.cancel")}
          </Button>
          <Button type="submit" busy={save.isPending} disabled={!valid}>
            {t("app.save")}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
