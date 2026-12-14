"use client";

import type { Tariff } from "@zarify/shared";
import { Field, MoneyInput } from "@/components/ui";
import { useI18n } from "@/lib/i18n";

export type TariffDraft = { [K in keyof Tariff]: number | "" };
export const EMPTY_TARIFF: TariffDraft = { baseDeliveryFee: "", includedKm: 1.5, perKmFee: "", freeDeliveryFrom: 0, serviceFee: 0, courierBasePay: "", courierPerKm: 0 };

export function tariffFromDraft(tf: TariffDraft): Tariff {
  const n = (v: number | "") => (v === "" ? 0 : v);
  return { baseDeliveryFee: n(tf.baseDeliveryFee), includedKm: n(tf.includedKm), perKmFee: n(tf.perKmFee), freeDeliveryFrom: n(tf.freeDeliveryFrom), serviceFee: n(tf.serviceFee), courierBasePay: n(tf.courierBasePay), courierPerKm: n(tf.courierPerKm) };
}

/** Delivery prices and courier pay, in the city's currency (cities and delivery zones). */
export function TariffFields({ value: tf, onChange: setTf }: { value: TariffDraft; onChange: (v: TariffDraft) => void }) {
  const { t } = useI18n();
  return (
    <>
      <div className="form-row">
        <Field label={t("cities.baseFee")}>
          <MoneyInput required value={tf.baseDeliveryFee} onChange={(v) => setTf({ ...tf, baseDeliveryFee: v })} />
        </Field>
        <Field label={t("cities.includedKm")}>
          <input
            type="number"
            dir="ltr"
            min={0}
            max={50}
            step={0.1}
            required
            value={tf.includedKm}
            onChange={(e) => setTf({ ...tf, includedKm: e.target.value === "" ? "" : Number(e.target.value) })}
          />
        </Field>
      </div>
      <div className="form-row">
        <Field label={t("cities.perKm")}>
          <MoneyInput required value={tf.perKmFee} onChange={(v) => setTf({ ...tf, perKmFee: v })} />
        </Field>
        <Field label={t("cities.serviceFee")} hint={t("cities.serviceFeeHint")}>
          <MoneyInput value={tf.serviceFee} onChange={(v) => setTf({ ...tf, serviceFee: v })} />
        </Field>
      </div>
      <Field label={t("cities.freeFrom")} hint={t("cities.freeFromHint")}>
        <MoneyInput value={tf.freeDeliveryFrom} onChange={(v) => setTf({ ...tf, freeDeliveryFrom: v })} />
      </Field>
      <div className="form-row">
        <Field label={t("cities.courierBasePay")} hint={t("cities.courierPayHint")}>
          <MoneyInput required value={tf.courierBasePay} onChange={(v) => setTf({ ...tf, courierBasePay: v })} />
        </Field>
        <Field label={t("cities.courierPerKm")}>
          <MoneyInput value={tf.courierPerKm} onChange={(v) => setTf({ ...tf, courierPerKm: v })} />
        </Field>
      </div>
    </>
  );
}
