"use client";

import type { CurrencyCode } from "@zarify/shared";
import { useI18n } from "@/lib/i18n";
import type { AdminStore } from "@/lib/types";

/** Venue balance per currency: positive means Shaeen Adolt owes the venue, negative (red) the other way. */
export function BalanceCell({ balance }: { balance: AdminStore["balance"] }) {
  const { t, money } = useI18n();
  const rows = (Object.entries(balance) as [CurrencyCode, number][]).filter(([, v]) => v !== 0);
  if (!rows.length) return <span className="muted">{t("stores.settled")}</span>;
  return (
    <>
      {rows.map(([c, v]) => (
        <div key={c} className={v > 0 ? "num" : "num danger"} title={v > 0 ? t("stores.owesStore") : t("stores.storeOwes")}>
          <bdi dir="ltr">
            {v > 0 ? "" : "−"}
            {money(Math.abs(v), c)}
          </bdi>
        </div>
      ))}
    </>
  );
}
