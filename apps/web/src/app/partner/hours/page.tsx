"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Icon } from "@zarify/icons/web";
import { normalizeHours, validateHours, type Interval, type Weekday, type WeeklyHours } from "@zarify/shared";
import { Button, Card, Loading } from "@/components/ui";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useCurrentStore } from "@/lib/partner";
import { useToast } from "@/lib/toast";

const ORDER: Weekday[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const DEFAULT = normalizeHours({ daily: [["09:00", "22:00"]] })!;

export default function HoursPage() {
  const { t, error } = useI18n();
  const { store, profile, canManage } = useCurrentStore();
  const qc = useQueryClient();
  const toast = useToast();
  const [always, setAlways] = useState(false);
  const [hours, setHours] = useState<WeeklyHours>(DEFAULT);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!profile) return;
    setAlways(profile.hours === null);
    setHours(profile.hours ?? DEFAULT);
  }, [profile]);

  const save = useMutation({
    mutationFn: () => api(`/partner/stores/${store.id}/hours`, { method: "PUT", body: { hours: always ? null : hours } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["partner", "profile", store.id] });
      toast(t("partner.hours.saved"));
    },
  });

  if (!profile) return <Loading />;
  const setDay = (d: Weekday, v: Interval[]) => {
    setLocalError(null);
    setHours((h) => ({ ...h, [d]: v }));
  };

  return (
    <div className="stack" style={{ maxWidth: 760 }}>
      <div className="page-head">
        <h1>{t("partner.hours.title")}</h1>
      </div>
      <p className="muted" style={{ margin: 0 }}>
        {t("partner.hours.hint", { tz: profile.timezone })}
      </p>
      {!canManage && <p className="muted" style={{ margin: 0 }}>{t("partner.readOnly")}</p>}
      <Card>
        <label className="check" style={{ marginBottom: 12 }}>
          <input type="checkbox" checked={always} disabled={!canManage} onChange={(e) => setAlways(e.target.checked)} />
          {t("partner.hours.alwaysOpen")}
        </label>
        {!always && (
          <fieldset disabled={!canManage} style={{ border: 0, padding: 0, margin: 0 }}>
            {ORDER.map((d) => (
              <div key={d} className="hours-row">
                <strong>{t(`partner.hours.days.${d}`)}</strong>
                <div>
                  {!hours[d].length && <span className="muted interval">{t("partner.hours.closed")}</span>}
                  {hours[d].map(([a, b], i) => (
                    <span key={i} className="interval">
                      <input type="time" dir="ltr" aria-label={t("partner.hours.opens", { day: t(`partner.hours.days.${d}`), n: i + 1 })} value={a} required onChange={(e) => setDay(d, hours[d].map((x, j) => (j === i ? [e.target.value, x[1]] : x)))} />
                      –
                      <input type="time" dir="ltr" aria-label={t("partner.hours.closes", { day: t(`partner.hours.days.${d}`), n: i + 1 })} value={b} required onChange={(e) => setDay(d, hours[d].map((x, j) => (j === i ? [x[0], e.target.value] : x)))} />
                      <button type="button" className="icon-btn" aria-label={t("partner.hours.removeInterval")} onClick={() => setDay(d, hours[d].filter((_, j) => j !== i))}>
                        <Icon name="x" />
                      </button>
                    </span>
                  ))}
                  {hours[d].length < 4 && (
                    <Button type="button" variant="ghost" onClick={() => setDay(d, [...hours[d], hours[d].length ? [hours[d].at(-1)![1], "23:00"] : ["09:00", "22:00"]])}>
                      {t("partner.hours.addInterval")}
                    </Button>
                  )}
                </div>
              </div>
            ))}
            <div className="row wrap gap-8" style={{ marginTop: 12 }}>
              <Button type="button" variant="secondary" onClick={() => setHours((h) => Object.fromEntries(ORDER.map((d) => [d, h.mon.map((x) => [...x] as Interval)])) as WeeklyHours)}>
                {t("partner.hours.copyToAll")}
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() =>
                  // Whole day from first opening to last closing, then cut out 12:30–13:30.
                  setHours((h) => ({ ...h, fri: normalizeHours({ daily: [h.fri.length ? [h.fri[0]![0], h.fri.at(-1)![1]] : ["09:00", "22:00"]], fri_break: ["12:30", "13:30"] })!.fri }))
                }
              >
                <Icon name="mosque" /> {t("partner.hours.fridayBreak")}
              </Button>
            </div>
          </fieldset>
        )}
      </Card>
      {(localError || save.error) && <p className="form-error">{localError ? t(`errors.${localError}`) : error(save.error)}</p>}
      {canManage && (
        <div>
          <Button
            busy={save.isPending}
            onClick={() => {
              const err = always ? null : validateHours(hours);
              if (err) return setLocalError(err);
              save.mutate();
            }}
          >
            {t("app.save")}
          </Button>
        </div>
      )}
    </div>
  );
}
