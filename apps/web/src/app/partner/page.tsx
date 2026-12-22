"use client";

import { Icon } from "@zarify/icons/web";
import { pollMs, VENUE_REASONS } from "@zarify/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { optionsLabel } from "@/components/menu-options";
import { Button, Dialog, Empty, ErrorBox, Loading, StatusBadge } from "@/components/ui";
import { api } from "@/lib/api";
import { enableSound, soundEnabled } from "@/lib/beep";
import { useI18n } from "@/lib/i18n";
import { useCurrentStore, usePartnerSummary } from "@/lib/partner";
import type { PartnerOrder, StoreCourier } from "@/lib/types";

type Tab = "new" | "work" | "ready" | "done" | "scheduled";
const COLUMNS: ("new" | "work" | "ready")[] = ["new", "work", "ready"];

function useOrders(storeId: string, tab: Tab, enabled = true) {
  return useQuery({
    queryKey: ["partner", "orders", storeId, tab],
    queryFn: () => api<PartnerOrder[]>(`/partner/stores/${storeId}/orders?tab=${tab}`),
    refetchInterval: () => pollMs(tab === "done" ? 30_000 : 5000),
    enabled,
  });
}

export default function OrdersBoard() {
  const { t, num } = useI18n();
  const { store } = useCurrentStore();
  const [view, setView] = useState<"board" | "preorders" | "history">("board");
  const preorders = usePartnerSummary(store.id).data?.counts.scheduled ?? 0;
  const [sound, setSound] = useState(soundEnabled());

  return (
    <div className="stack">
      <div className="page-head">
        <h1>{t("partner.nav.orders")}</h1>
        <div className="tabs" role="group">
          <button type="button" aria-pressed={view === "board"} onClick={() => setView("board")}>
            {t("partner.orders.board")}
          </button>
          <button type="button" aria-pressed={view === "preorders"} onClick={() => setView("preorders")}>
            {t("partner.orders.preorders")} {preorders ? <span className="num">({num(preorders)})</span> : null}
          </button>
          <button type="button" aria-pressed={view === "history"} onClick={() => setView("history")}>
            {t("partner.orders.history")}
          </button>
        </div>
        <Button variant={sound ? "ghost" : "secondary"} disabled={sound} onClick={() => setSound(enableSound())}>
          <Icon name={sound ? "bell" : "bell-slash"} />
          {sound ? t("partner.orders.soundOn") : t("partner.orders.soundOff")}
        </Button>
      </div>
      {view === "board" ? (
        <div className="board">
          {COLUMNS.map((c) => (
            <Column key={`${store.id}-${c}`} tab={c} />
          ))}
        </div>
      ) : view === "preorders" ? (
        <Preorders />
      ) : (
        <History />
      )}
    </div>
  );
}

function Preorders() {
  const { t } = useI18n();
  const { store } = useCurrentStore();
  const orders = useOrders(store.id, "scheduled");
  return (
    <div className="stack">
      <p className="muted">{t("partner.orders.preordersHint")}</p>
      {orders.error ? (
        <ErrorBox error={orders.error} onRetry={() => orders.refetch()} />
      ) : !orders.data ? (
        <Loading />
      ) : !orders.data.length ? (
        <p className="muted pad center card">{t("partner.orders.empty")}</p>
      ) : (
        <div className="board">{orders.data.map((o) => <OrderCard key={o.id} order={o} />)}</div>
      )}
    </div>
  );
}

function Column({ tab }: { tab: "new" | "work" | "ready" }) {
  const { t, num } = useI18n();
  const { store } = useCurrentStore();
  const orders = useOrders(store.id, tab);
  const title = tab === "work" && store.type === "shop" ? t("partner.orders.columns.workShop") : t(`partner.orders.columns.${tab}`);
  return (
    <section className="column" aria-label={title}>
      <h2>
        {title} {orders.data && <span className="muted num">{num(orders.data.length)}</span>}
      </h2>
      {orders.error ? (
        <ErrorBox error={orders.error} onRetry={() => orders.refetch()} />
      ) : !orders.data ? (
        <Loading />
      ) : !orders.data.length ? (
        <p className="muted pad center card">{t("partner.orders.empty")}</p>
      ) : (
        orders.data.map((o) => <OrderCard key={o.id} order={o} />)
      )}
    </section>
  );
}

function OrderCard({ order: o }: { order: PartnerOrder }) {
  const { t, money, num, date, loc, error } = useI18n();
  const { store } = useCurrentStore();
  const qc = useQueryClient();
  const [dialog, setDialog] = useState<"reject" | "cancel" | "assign" | null>(null);
  const act = useMutation({
    mutationFn: (v: { path: string; body?: object }) => api(`/partner/orders/${o.id}/${v.path}`, { body: v.body ?? {} }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["partner"] });
      setDialog(null);
    },
  });
  // Shaeen Adolt's number rings the staff member's phone, then connects them to the customer.
  const callCustomer = useMutation({ mutationFn: () => api<{ ok: true }>(`/orders/${o.id}/call`, { method: "POST" }) });
  const busy = (p: string) => act.isPending && act.variables?.path === p;
  const own = o.fulfillment === "delivery" && o.deliveryMode === "own";
  const pickup = o.fulfillment === "pickup";
  const mins = Math.max(0, Math.round((Date.now() - Date.parse(o.createdAt)) / 60_000));
  const courierName = o.courier?.user.name ?? "";

  return (
    <article className={`order-card ${o.status === "placed" ? "fresh" : ""}`} aria-label={`№${o.number}`}>
      <div className="top">
        <strong className="num">№{num(o.number)}</strong>
        <span className="muted small num">
          {date(o.createdAt)} · {num(mins)}′
        </span>
        <span className="grow" />
        <strong className="num">{money(o.total, o.currency)}</strong>
      </div>
      <div className="small muted">
        {pickup ? t("partner.orders.pickup") : own ? t("partner.orders.ownDelivery") : t("partner.orders.delivery")} · {t("partner.orders.cash")}
        {o.changeFrom ? ` · ${t("partner.orders.changeFrom", { amount: money(o.changeFrom, o.currency) })}` : ""}
      </div>
      {o.scheduledFor && <div className="note"><Icon name="alarm" /> {t("partner.orders.scheduled", { time: date(o.scheduledFor, true) })}</div>}
      {o.releaseAt && <div className="small muted"><Icon name="clock-countdown" /> {t("partner.orders.releaseAt", { time: date(o.releaseAt) })}</div>}
      <ul>
        {o.items.map((i) => (
          <li key={i.id}>
            {loc(i.name)}{" "}
            <span className="muted num">{i.unit === "kg" ? `${num(i.quantity)} ${t("app.kg")}` : `× ${num(i.quantity)}`}</span>
            {!!i.options?.length && <div className="line-options">{optionsLabel(i.options, loc)}</div>}
          </li>
        ))}
      </ul>
      {o.comment && <div className="note"><Icon name="chat-circle-dots" /> {o.comment}</div>}
      {(o.canCall || (pickup && o.customer.phone && o.status !== "delivered")) && (
        <div className="row gap-8 customer-line">
          <Icon name="user" />
          <span className="grow">{o.customer.name || t("partner.orders.customer")}</span>
          {o.canCall ? (
            <Button variant="secondary" busy={callCustomer.isPending} onClick={() => callCustomer.mutate()}>
              <Icon name="phone" /> {t("partner.orders.callCustomer")}
            </Button>
          ) : (
            <a className="ltr" href={`tel:${o.customer.phone}`}>
              {o.customer.phone}
            </a>
          )}
        </div>
      )}
      {callCustomer.isSuccess && <p className="small muted">{t("partner.orders.calling")}</p>}
      {callCustomer.error && <p className="form-error">{error(callCustomer.error)}</p>}
      {o.fulfillment === "delivery" && (o.status === "cooking" || o.status === "ready") && (
        <div className="courier-line">
          <Icon name="moped" />{" "}
          {!o.courier ? t("partner.orders.courierWaiting") : o.courierArrivedAt ? t("partner.orders.courierArrived", { name: courierName }) : t("partner.orders.courierOnWay", { name: courierName })}
        </div>
      )}
      {act.error && dialog === null && <p className="form-error">{error(act.error)}</p>}

      {o.status === "placed" && (
        <div className="actions">
          <Button variant="danger" onClick={() => setDialog("reject")}>
            {t("partner.orders.reject")}
          </Button>
          <Button busy={busy("accept")} onClick={() => act.mutate({ path: "accept" })} style={{ flex: 2 }}>
            {t("partner.orders.accept")}
          </Button>
        </div>
      )}
      {o.status === "cooking" && (
        <>
          {own && (
            <Button variant="secondary" onClick={() => setDialog("assign")}>
              <Icon name={o.courier ? "arrows-clockwise" : "moped"} /> {o.courier ? t("partner.orders.reassign", { name: courierName }) : t("partner.orders.assign")}
            </Button>
          )}
          <div className="actions">
            <Button variant="ghost" onClick={() => setDialog("cancel")} style={{ flex: "none" }}>
              {t("partner.orders.cancel")}
            </Button>
            <Button busy={busy("ready")} onClick={() => act.mutate({ path: "ready" })}>
              {pickup ? t("partner.orders.readyPickup") : own ? t("partner.orders.readyOwn") : t("partner.orders.ready")}
            </Button>
          </div>
        </>
      )}
      {o.status === "ready" && pickup && (
        <div className="row gap-8">
          <Button busy={busy("handover")} onClick={() => act.mutate({ path: "handover" })}>
            <Icon name="check-circle" /> {t("partner.orders.handover")}
          </Button>
          <Button
            variant="ghost"
            busy={busy("no-show")}
            style={{ flex: "none" }}
            onClick={() => {
              if (window.confirm(t("partner.orders.noShowConfirm", { n: o.number }))) act.mutate({ path: "no-show", body: { reason: t("partner.orders.noShowReason") } });
            }}
          >
            {t("partner.orders.noShow")}
          </Button>
        </div>
      )}
      {o.status === "ready" && own && (
        <Button variant="secondary" onClick={() => setDialog("assign")}>
          <Icon name={o.courier ? "arrows-clockwise" : "moped"} /> {o.courier ? t("partner.orders.reassign", { name: courierName }) : t("partner.orders.assign")}
        </Button>
      )}

      <Dialog
        open={dialog === "reject" || dialog === "cancel"}
        onClose={() => setDialog(null)}
        title={dialog === "cancel" ? t("partner.orders.cancelTitle", { n: o.number }) : t("partner.orders.rejectTitle", { n: o.number })}
        footer={
          <Button variant="secondary" onClick={() => setDialog(null)}>
            {t("app.close")}
          </Button>
        }
      >
        <div className="stack" style={{ gap: 8 }}>
          {VENUE_REASONS.map((r) => (
            <Button
              key={r}
              variant="secondary"
              busy={act.isPending}
              onClick={() => act.mutate({ path: dialog === "cancel" ? "cancel" : "reject", body: { reason: t(`partner.orders.reasons.${r}`), code: r } })}
            >
              {t(`partner.orders.reasons.${r}`)}
            </Button>
          ))}
        </div>
        {act.error && <p className="form-error">{error(act.error)}</p>}
      </Dialog>
      {dialog === "assign" && (
        <AssignDialog
          order={o}
          storeId={store.id}
          busy={act.isPending}
          error={act.error}
          onPick={(courierId) => act.mutate({ path: "assign", body: { courierId } })}
          onClose={() => setDialog(null)}
        />
      )}
    </article>
  );
}

function AssignDialog(p: { order: PartnerOrder; storeId: string; busy: boolean; error: unknown; onPick: (id: string) => void; onClose: () => void }) {
  const { t, money, error } = useI18n();
  const couriers = useQuery({ queryKey: ["partner", "couriers", p.storeId], queryFn: () => api<StoreCourier[]>(`/partner/stores/${p.storeId}/couriers`) });
  const list = (couriers.data ?? []).filter((c) => c.status === "active").sort((a, b) => Number(b.online) - Number(a.online));
  return (
    <Dialog
      open
      onClose={p.onClose}
      title={t("partner.orders.assignTitle", { n: p.order.number })}
      footer={
        <Button variant="secondary" onClick={p.onClose}>
          {t("app.close")}
        </Button>
      }
    >
      {couriers.isLoading ? (
        <Loading />
      ) : !list.length ? (
        <p className="muted">{t("partner.orders.noCouriers")}</p>
      ) : (
        <ul className="list">
          {list.map((c) => (
            <li key={c.userId}>
              <span className="grow">
                {c.user.name}
                <div className="small muted">
                  {c.online ? t("partner.orders.online") : t("partner.orders.offline")}
                  {c.openCash > 0 && ` · ${t("partner.orders.cashOnHand", { amount: money(c.openCash, p.order.currency) })}`}
                </div>
              </span>
              <Button variant="secondary" disabled={p.busy || c.userId === p.order.courier?.userId} onClick={() => p.onPick(c.userId)}>
                {t("partner.orders.assign")}
              </Button>
            </li>
          ))}
        </ul>
      )}
      {!!p.error && <p className="form-error">{error(p.error)}</p>}
    </Dialog>
  );
}

function History() {
  const { t, money, num, date } = useI18n();
  const { store } = useCurrentStore();
  const orders = useOrders(store.id, "done");
  if (orders.error) return <ErrorBox error={orders.error} onRetry={() => orders.refetch()} />;
  if (!orders.data) return <Loading />;
  if (!orders.data.length) return <Empty>{t("partner.orders.empty")}</Empty>;
  return (
    <div className="table-wrap">
      <table>
        <tbody>
          {orders.data.map((o) => (
            <tr key={o.id}>
              <td className="num">№{num(o.number)}</td>
              <td className="num muted">{date(o.createdAt, true)}</td>
              <td>
                {o.fulfillment === "pickup" ? t("partner.orders.pickup") : o.courier?.user.name ?? t("partner.orders.delivery")}
                {(o.cancelReason || o.cancelCode === "unanswered") && <div className="small muted">{o.cancelReason || t("orders.unanswered")}</div>}
              </td>
              <td>
                <StatusBadge status={o.status} />
              </td>
              <td className="end num">{money(o.total, o.currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
