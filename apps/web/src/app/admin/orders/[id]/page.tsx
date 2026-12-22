"use client";

import { Icon } from "@zarify/icons/web";
import { pollMs } from "@zarify/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { canTransition } from "@zarify/shared";
import { optionsLabel } from "@/components/menu-options";
import { Badge, Button, Card, Dialog, ErrorBox, Field, Loading, PageHead, StatusBadge } from "@/components/ui";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useCouriers } from "@/lib/queries";
import { useToast } from "@/lib/toast";
import type { AdminOrder } from "@/lib/types";

export default function OrderPage() {
  const { id } = useParams<{ id: string }>();
  const { t, money, num, date, loc } = useI18n();
  const order = useQuery({ queryKey: ["admin", "order", id], queryFn: () => api<AdminOrder>(`/admin/orders/${id}`), refetchInterval: () => pollMs(10_000) });
  const [dialog, setDialog] = useState<"cancel" | "assign" | null>(null);

  if (order.error) return <ErrorBox error={order.error} onRetry={() => order.refetch()} />;
  const o = order.data;
  if (!o) return <Loading />;

  const canCancel = canTransition(o.status, "cancelled", "admin", o.fulfillment);
  const canAssign = o.fulfillment === "delivery" && ["placed", "cooking", "ready"].includes(o.status);
  const a = o.address;
  const addressExtra = a
    ? [a.entrance && t("orders.entrance", { v: a.entrance }), a.floor && t("orders.floor", { v: a.floor }), a.flat && t("orders.flat", { v: a.flat }), a.intercom && t("orders.intercom", { v: a.intercom })].filter(Boolean).join(", ")
    : "";

  return (
    <div className="stack">
      <PageHead
        title={
          <span className="row wrap gap-12">
            {t("orders.heading", { n: o.number })}
            <StatusBadge status={o.status} />
          </span>
        }
        back={{ href: "/admin/orders", label: t("orders.title") }}
      >
        {canCancel && (
          <Button variant="danger" onClick={() => setDialog("cancel")}>
            {t("orders.cancel")}
          </Button>
        )}
      </PageHead>

      <div className="grid grid-2">
        <div className="stack">
          <Card title={t("orders.items")}>
            <ul className="list">
              {o.items.map((i) => (
                <li key={i.id}>
                  <span className="grow">
                    {loc(i.name)}
                    {!!i.options?.length && <span className="line-options"> · {optionsLabel(i.options, loc)}</span>}
                  </span>
                  <span className="muted num">
                    {i.unit === "kg" ? `${num(i.quantity)} ${t("app.kg")}` : `× ${num(i.quantity)}`}
                  </span>
                  <span className="num">{money(i.lineTotal, o.currency)}</span>
                </li>
              ))}
            </ul>
            <dl className="kv" style={{ marginTop: 12 }}>
              <dt>{t("orders.subtotal")}</dt>
              <dd className="num">{money(o.subtotal, o.currency)}</dd>
              {o.deliveryFee > 0 && (
                <>
                  <dt>{t("orders.deliveryFee")}</dt>
                  <dd className="num">{money(o.deliveryFee, o.currency)}</dd>
                </>
              )}
              {o.serviceFee > 0 && (
                <>
                  <dt>{t("orders.serviceFee")}</dt>
                  <dd className="num">{money(o.serviceFee, o.currency)}</dd>
                </>
              )}
              {o.discount > 0 && (
                <>
                  <dt>
                    {t("orders.discount")}
                    {o.promoCode && <span className="ltr"> · {o.promoCode}</span>}
                  </dt>
                  <dd className="num">
                    <bdi dir="ltr">−{money(o.discount, o.currency)}</bdi>
                  </dd>
                </>
              )}
              {o.tip > 0 && (
                <>
                  <dt>{t("orders.tip")}</dt>
                  <dd className="num">{money(o.tip, o.currency)}</dd>
                </>
              )}
              <dt>
                <strong>{t("orders.total")}</strong>
              </dt>
              <dd className="num">
                <strong>{money(o.total, o.currency)}</strong>
              </dd>
            </dl>
          </Card>

          <Card title={t("orders.timeline")}>
            <ol className="timeline">
              {o.events.map((e) => (
                <li key={e.id}>
                  <span className="dot" />
                  <span className="num muted">{date(e.createdAt, true)}</span>
                  <span className="grow">
                    {t(`status.${e.to}`)} <span className="muted small">· {t(`orders.actors.${e.actor}`)}</span>
                  </span>
                </li>
              ))}
            </ol>
            {(o.cancelReason || o.cancelCode === "unanswered") && (
              <p className="small" style={{ marginBottom: 0 }}>
                <span className="muted">{t("orders.cancelReason")}:</span> {o.cancelReason || t("orders.unanswered")}
              </p>
            )}
            {o.noShowAt && (
              <p className="small" style={{ marginBottom: 0 }}>
                <Badge tone="warn">{t("orders.noShow")}</Badge> <span className="muted">{t("orders.noShowHint")}</span>
              </p>
            )}
          </Card>

          {!!o.calls?.length && (
            <Card title={t("orders.calls")}>
              <ul className="list">
                {o.calls.map((c) => (
                  <li key={c.id}>
                    <span className="num muted">{date(c.createdAt, true)}</span>
                    <span className="grow">{c.fromUserId === o.courier?.userId ? t("orders.callBy.courier") : t("orders.callBy.customer")}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>

        <div className="stack">
          <Card>
            <dl className="kv">
              <dt>{t("orders.store")}</dt>
              <dd>
                <Link href={`/admin/stores/${o.store.id}`}>{o.store.name}</Link>
              </dd>
              <dt>{t("orders.customer")}</dt>
              <dd>
                {o.customer.name} <a className="ltr" href={`tel:${o.customer.phone}`}>{o.customer.phone}</a>
              </dd>
              <dt>{t("orders.created")}</dt>
              <dd className="num">{date(o.createdAt, true)}</dd>
              {o.scheduledFor && (
                <>
                  <dt>{t("orders.scheduled")}</dt>
                  <dd className="num">{date(o.scheduledFor, true)}</dd>
                </>
              )}
              <dt>{o.fulfillment === "delivery" ? t("orders.delivery") : t("orders.pickup")}</dt>
              <dd>
                {o.fulfillment === "delivery" ? t(`orders.${o.deliveryMode}`) : "—"}
                {o.distanceKm > 0 && (
                  <span className="muted num">
                    {" "}
                    · {num(Math.round(o.distanceKm * 10) / 10)} {t("app.km")} {o.distanceByRoad ? t("orders.byRoad") : t("orders.straightLine")}
                  </span>
                )}
              </dd>
              {a && (
                <>
                  <dt>{t("orders.address")}</dt>
                  <dd>
                    {a.street}
                    {addressExtra && <div className="small muted">{addressExtra}</div>}
                    {a.comment && <div className="small muted">{a.comment}</div>}
                  </dd>
                </>
              )}
              <dt>{o.payment === "cash" ? t("orders.cash") : t("orders.card")}</dt>
              <dd>{o.changeFrom ? t("orders.changeFrom", { amount: money(o.changeFrom, o.currency) }) : "—"}</dd>
              {o.comment && (
                <>
                  <dt>{t("orders.comment")}</dt>
                  <dd>{o.comment}</dd>
                </>
              )}
            </dl>
          </Card>

          {o.fulfillment === "delivery" && (
            <Card
              title={t("orders.courier")}
              actions={
                canAssign && (
                  <Button variant="secondary" onClick={() => setDialog("assign")}>
                    {o.courier ? t("orders.reassign") : t("orders.assign")}
                  </Button>
                )
              }
            >
              {o.courier ? (
                <p style={{ margin: 0 }}>
                  {o.courier.user.name} <a className="ltr" href={`tel:${o.courier.user.phone}`}>{o.courier.user.phone}</a>
                </p>
              ) : (
                <p className="muted" style={{ margin: 0 }}>
                  {t("orders.noCourier")}
                </p>
              )}
            </Card>
          )}

          {o.ledger.length > 0 && (
            <Card title={t("orders.ledger")}>
              <ul className="list">
                {o.ledger.map((l) => (
                  <li key={l.id}>
                    <span className="grow">
                      {t(`reasons.${l.reason}`)}
                      <div className="small muted with-icon">
                        {t(`parties.${l.fromParty}`)} <Icon name="arrow-right" /> {t(`parties.${l.toParty}`)}
                      </div>
                    </span>
                    <span className="num">{money(l.amount, l.currency)}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {o.rating && (
            <Card title={t("orders.rating")}>
              <div className="row gap-12 wrap">
                <span>
                  {t("orders.ratingFood")}: <strong className="num">{num(o.rating.food)}</strong>/<span className="num">{num(5)}</span>
                </span>
                {o.rating.courier != null && (
                  <span>
                    {t("orders.ratingCourier")}: <strong className="num">{num(o.rating.courier)}</strong>/<span className="num">{num(5)}</span>
                  </span>
                )}
                {o.rating.tags.map((tag) => (
                  <Badge key={tag}>{tag}</Badge>
                ))}
              </div>
              {o.rating.comment && <p style={{ marginBottom: 0 }}>{o.rating.comment}</p>}
            </Card>
          )}
        </div>
      </div>

      <CancelDialog order={o} open={dialog === "cancel"} onClose={() => setDialog(null)} />
      {dialog === "assign" && <AssignDialog order={o} onClose={() => setDialog(null)} />}
    </div>
  );
}

function useOrderMutation<V>(order: AdminOrder, fn: (v: V) => Promise<unknown>, done: (v: V) => string, onClose: () => void) {
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: fn,
    onSuccess: (_, v) => {
      qc.invalidateQueries({ queryKey: ["admin"] });
      toast(done(v));
      onClose();
    },
  });
}

function CancelDialog({ order, open, onClose }: { order: AdminOrder; open: boolean; onClose: () => void }) {
  const { t, error } = useI18n();
  const [reason, setReason] = useState("");
  const m = useOrderMutation(order, (r: string) => api(`/admin/orders/${order.id}/cancel`, { body: { reason: r } }), () => t("orders.cancelled"), onClose);
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t("orders.cancelTitle", { n: order.number })}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t("app.close")}
          </Button>
          <Button variant="danger" busy={m.isPending} disabled={!reason.trim()} onClick={() => m.mutate(reason.trim())}>
            {t("orders.cancel")}
          </Button>
        </>
      }
    >
      <Field label={t("orders.reason")} hint={t("orders.reasonSeen")}>
        <textarea rows={3} maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
      {m.error && <p className="form-error">{error(m.error)}</p>}
    </Dialog>
  );
}

function AssignDialog({ order, onClose }: { order: AdminOrder; onClose: () => void }) {
  const { t, error, money } = useI18n();
  const couriers = useCouriers();
  const m = useOrderMutation(
    order,
    (courierId: string | null) => api(`/admin/orders/${order.id}/assign`, { body: { courierId } }),
    (id) => (id ? t("orders.assigned") : t("orders.unassigned")),
    onClose,
  );
  const storeId = order.store.id;
  // Same eligibility as the server: own-delivery orders go to that venue's couriers, the rest to Shaeen Adolt couriers.
  const candidates = (couriers.data ?? []).filter(
    (c) =>
      c.status === "active" &&
      c.userId !== order.courier?.userId &&
      (order.deliveryMode === "own" ? c.store?.id === storeId : c.kind === "platform"),
  );
  candidates.sort((a, b) => Number(b.online) - Number(a.online) || a.activeOrders - b.activeOrders);

  return (
    <Dialog
      open
      onClose={onClose}
      title={t("orders.assignTitle", { n: order.number })}
      footer={
        <>
          {order.courier && (
            <Button variant="danger" busy={m.isPending} onClick={() => m.mutate(null)}>
              {t("orders.unassign")}
            </Button>
          )}
          <Button variant="secondary" onClick={onClose}>
            {t("app.close")}
          </Button>
        </>
      }
    >
      {couriers.isLoading ? (
        <Loading />
      ) : !candidates.length ? (
        <p className="muted">{t("orders.noCandidates")}</p>
      ) : (
        <ul className="list" style={{ maxHeight: 360, overflowY: "auto" }}>
          {candidates.map((c) => {
            const cash = c.openCash.find((x) => x.currency === order.currency)?.amount ?? 0;
            return (
              <li key={c.userId}>
                <span className="grow">
                  {c.user.name}
                  <div className="small muted">
                    {c.online ? t("couriers.online") : t("couriers.offline")}
                    {c.activeOrders > 0 && ` · ${t("couriers.activeOrders")}: ${c.activeOrders}`}
                    {cash > 0 && ` · ${t("couriers.cash")}: ${money(cash, order.currency)}`}
                  </div>
                </span>
                <Button variant="secondary" disabled={c.activeOrders > 0 || m.isPending} onClick={() => m.mutate(c.userId)}>
                  {t("orders.assign")}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      {m.error && <p className="form-error">{error(m.error)}</p>}
    </Dialog>
  );
}
