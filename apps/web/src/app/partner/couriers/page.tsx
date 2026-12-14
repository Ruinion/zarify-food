"use client";

import { pollMs } from "@zarify/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Badge, Button, Card, Dialog, Empty, ErrorBox, Loading } from "@/components/ui";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useCurrentStore } from "@/lib/partner";
import { useToast } from "@/lib/toast";
import type { StoreCourier } from "@/lib/types";

export default function CouriersPage() {
  const { t, money, error } = useI18n();
  const { store } = useCurrentStore();
  const qc = useQueryClient();
  const toast = useToast();
  const key = ["partner", "couriers", store.id];
  const couriers = useQuery({ queryKey: key, queryFn: () => api<StoreCourier[]>(`/partner/stores/${store.id}/couriers`), refetchInterval: () => pollMs(15_000) });
  const [confirm, setConfirm] = useState<StoreCourier | null>(null);
  const handIn = useMutation({
    mutationFn: (c: StoreCourier) => api(`/partner/stores/${store.id}/couriers/${c.userId}/hand-in`, { body: { amount: c.openCash } }),
    onSuccess: (_, c) => {
      qc.invalidateQueries({ queryKey: ["partner"] });
      toast(t("partner.couriers.done", { amount: money(c.openCash, store.currency), name: c.user.name }));
      setConfirm(null);
    },
  });

  return (
    <div className="stack" style={{ maxWidth: 760 }}>
      <div className="page-head">
        <h1>{t("partner.nav.couriers")}</h1>
      </div>
      <p className="muted" style={{ margin: 0 }}>
        {store.deliveryMode === "own" ? t("partner.couriers.hint") : t("partner.couriers.platform")}
      </p>
      {couriers.error ? (
        <ErrorBox error={couriers.error} onRetry={() => couriers.refetch()} />
      ) : !couriers.data ? (
        <Loading />
      ) : !couriers.data.length ? (
        <Empty>{t("partner.couriers.none")}</Empty>
      ) : (
        <Card>
          <ul className="list">
            {couriers.data.map((c) => (
              <li key={c.userId}>
                <span className="grow">
                  {c.user.name} <Badge tone={c.online ? "info" : "neutral"}>{c.online ? t("partner.orders.online") : t("partner.orders.offline")}</Badge>
                  <div className="small muted">
                    <a className="ltr" href={`tel:${c.user.phone}`}>
                      {c.user.phone}
                    </a>{" "}
                    · {c.openCash > 0 ? t("partner.couriers.openCash", { amount: money(c.openCash, store.currency) }) : t("partner.couriers.noCash")}
                  </div>
                </span>
                {c.openCash > 0 && <Button onClick={() => setConfirm(c)}>{t("partner.couriers.accept")}</Button>}
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Dialog
        open={!!confirm}
        onClose={() => setConfirm(null)}
        title={confirm ? t("partner.couriers.confirmTitle", { amount: money(confirm.openCash, store.currency) }) : ""}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirm(null)}>
              {t("app.cancel")}
            </Button>
            <Button busy={handIn.isPending} onClick={() => confirm && handIn.mutate(confirm)}>
              {t("partner.couriers.accept")}
            </Button>
          </>
        }
      >
        {confirm && <p style={{ margin: 0 }}>{t("partner.couriers.confirmText", { name: confirm.user.name })}</p>}
        {handIn.error && <p className="form-error">{error(handIn.error)}</p>}
      </Dialog>
    </div>
  );
}
