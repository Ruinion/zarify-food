"use client";

import type { PayoutAccount, PayoutRequestStatus } from "@zarify/shared";
import { Badge } from "@/components/ui";
import { useI18n } from "@/lib/i18n";

const TONE: Record<PayoutRequestStatus, "neutral" | "good" | "warn" | "bad" | "info"> = {
  requested: "warn",
  sending: "info",
  paid: "good",
  failed: "bad",
  cancelled: "neutral",
};

/** A payout request's state. */
export function PayoutStatus({ status }: { status: PayoutRequestStatus }) {
  const { t } = useI18n();
  return <Badge tone={TONE[status]}>{t(`payouts.statuses.${status}`)}</Badge>;
}

/** Where a courier's transfers go, in full: admins check it against the bank file. */
export function AccountText({ account: a }: { account: PayoutAccount }) {
  const { t } = useI18n();
  return (
    <div className="small">
      <div>{a.holder}</div>
      <div className="muted">
        {a.bank} · <span className="num">{a.kind === "bank" ? a.account : a.phone}</span>
        {a.kind === "bank" && a.bankCode ? (
          <>
            {" "}
            · {t("payouts.bankCode")} <span className="num">{a.bankCode}</span>
          </>
        ) : null}
      </div>
    </div>
  );
}
