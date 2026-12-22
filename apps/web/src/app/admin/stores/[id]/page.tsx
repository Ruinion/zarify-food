"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Icon } from "@zarify/icons/web";
import type { CurrencyCode } from "@zarify/shared";
import { BalanceCell } from "@/components/balance";
import { ProfileDialog } from "@/components/store-forms";
import { Button, Card, Dialog, Empty, ErrorBox, Field, Loading, MoneyInput, PageHead, Switch } from "@/components/ui";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useStores } from "@/lib/queries";
import { useToast } from "@/lib/toast";
import type { AdminStore, LedgerRow, StaffMember } from "@/lib/types";

export default function StorePage() {
  const { id } = useParams<{ id: string }>();
  const { t, loc } = useI18n();
  const stores = useStores();
  const store = stores.data?.find((s) => s.id === id);

  if (stores.error) return <ErrorBox error={stores.error} onRetry={() => stores.refetch()} />;
  if (!stores.data) return <Loading />;
  if (!store) return <ErrorBox error={new Error("not_found")} />;

  return (
    <div className="stack">
      <PageHead title={store.name} back={{ href: "/admin/stores", label: t("stores.title") }} sub={`${t(`stores.type.${store.partner.type}`)} · ${loc(store.cuisine)} · ${loc(store.address)}`}>
        <Link className="btn btn-secondary" href={`/admin/orders?storeId=${store.id}`}>
          <Icon name="receipt" />
          {t("nav.orders")}
        </Link>
      </PageHead>
      <div className="grid grid-2">
        <div className="stack">
          <Profile store={store} />
          <Settings store={store} />
          <Staff storeId={store.id} />
        </div>
        <div className="stack">
          <Balance store={store} />
          <Ledger store={store} />
        </div>
      </div>
    </div>
  );
}

function useInvalidate() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ["admin"] });
}

function Profile({ store }: { store: AdminStore }) {
  const { t, loc, num } = useI18n();
  const [editing, setEditing] = useState(false);
  return (
    <Card
      title={t("stores.profile")}
      actions={
        <Button variant="secondary" onClick={() => setEditing(true)}>
          {t("app.edit")}
        </Button>
      }
    >
      <div className="row gap-12" style={{ alignItems: "flex-start" }}>
        {store.imageUrl ? <span className="thumb-lg" style={{ backgroundImage: `url("${store.imageUrl}")` }} aria-hidden /> : null}
        <div className="stack grow" style={{ gap: 4 }}>
          <span>
            {loc(store.cuisine)} · {"$".repeat(store.priceLevel)}
          </span>
          <span className="muted">{loc(store.address)}</span>
          <span className="small muted ltr">
            {store.slug} · {num(store.lat)}, {num(store.lng)}
          </span>
          <span className="row wrap gap-8 small">
            {store.halal && <span className="with-icon"><Icon name="seal-check" />{store.halalCertUntil ? t("stores.halalUntil", { date: store.halalCertUntil.slice(0, 10) }) : t("stores.halal")}</span>}
            {store.freeDelivery && <span className="with-icon"><Icon name="truck" />{t("stores.freeDelivery")}</span>}
            {store.discountPercent > 0 && <span>−{num(store.discountPercent)}%</span>}
            {store.promoText && <span className="with-icon"><Icon name="gift" />{loc(store.promoText)}</span>}
          </span>
        </div>
      </div>
      {!store.imageUrl && <p className="muted small">{t("stores.noImage")}</p>}
      {editing && <ProfileDialog store={store} onClose={() => setEditing(false)} />}
    </Card>
  );
}

function Settings({ store }: { store: AdminStore }) {
  const { t, error } = useI18n();
  const toast = useToast();
  const invalidate = useInvalidate();
  const initial = () => ({
    deliveryMode: store.deliveryMode,
    platformFallback: store.platformFallback,
    minOrder: store.minOrder as number | "",
    commissionPercent: store.partner.commissionPercent as number | "",
  });
  const [f, setF] = useState(initial);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => setF(initial()), [store.id]);

  const patch = useMutation({
    mutationFn: (body: Record<string, unknown>) => api(`/admin/stores/${store.id}`, { method: "PATCH", body }),
    onSuccess: () => {
      invalidate();
      toast(t("app.saved"));
    },
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    patch.mutate({
      deliveryMode: f.deliveryMode,
      platformFallback: f.platformFallback,
      minOrder: f.minOrder || 0,
      commissionPercent: f.commissionPercent || 0,
    });
  }

  return (
    <Card
      title={t("stores.settings")}
      actions={
        <span className="row gap-8">
          <span className="small">{store.isOpen ? t("stores.open") : t("stores.closed")}</span>
          <Switch label={t("stores.open")} checked={store.isOpen} disabled={patch.isPending} onChange={(v) => patch.mutate({ isOpen: v })} />
        </span>
      }
    >
      <form className="form" onSubmit={submit}>
        <Field label={t("stores.deliveryMode")}>
          <select value={f.deliveryMode} onChange={(e) => setF({ ...f, deliveryMode: e.target.value as AdminStore["deliveryMode"] })}>
            <option value="platform">{t("stores.modes.platform")}</option>
            <option value="own">{t("stores.modes.own")}</option>
          </select>
        </Field>
        {f.deliveryMode === "own" && (
          <label className="check">
            <input type="checkbox" checked={f.platformFallback} onChange={(e) => setF({ ...f, platformFallback: e.target.checked })} />
            {t("stores.fallback")}
          </label>
        )}
        <div className="form-row">
          <Field label={`${t("stores.minOrder")}, ${store.city.currency}`}>
            <MoneyInput value={f.minOrder} onChange={(v) => setF({ ...f, minOrder: v })} />
          </Field>
          <Field label={t("stores.commission")}>
            <input
              type="number"
              dir="ltr"
              min={0}
              max={100}
              value={f.commissionPercent}
              onChange={(e) => setF({ ...f, commissionPercent: e.target.value === "" ? "" : Math.round(Number(e.target.value)) })}
            />
          </Field>
        </div>
        {patch.error && <p className="form-error">{error(patch.error)}</p>}
        <div>
          <Button type="submit" busy={patch.isPending}>
            {t("app.save")}
          </Button>
        </div>
      </form>
    </Card>
  );
}

function Staff({ storeId }: { storeId: string }) {
  const { t, error } = useI18n();
  const toast = useToast();
  const invalidate = useInvalidate();
  const staff = useQuery({ queryKey: ["admin", "staff", storeId], queryFn: () => api<StaffMember[]>(`/admin/stores/${storeId}/staff`) });
  const [form, setForm] = useState({ phone: "+", name: "", role: "manager" as StaffMember["role"] });
  const [removing, setRemoving] = useState<StaffMember | null>(null);

  const add = useMutation({
    mutationFn: () => api(`/admin/stores/${storeId}/staff`, { body: { ...form, phone: form.phone.replace(/[\s()-]/g, ""), name: form.name.trim() } }),
    onSuccess: () => {
      invalidate();
      setForm({ phone: "+", name: "", role: "manager" });
      toast(t("app.saved"));
    },
  });
  const remove = useMutation({
    mutationFn: (userId: string) => api(`/admin/stores/${storeId}/staff/${userId}`, { method: "DELETE" }),
    onSuccess: () => {
      invalidate();
      setRemoving(null);
    },
  });

  return (
    <Card title={t("stores.staff")}>
      {staff.error ? (
        <ErrorBox error={staff.error} onRetry={() => staff.refetch()} />
      ) : !staff.data ? (
        <Loading />
      ) : !staff.data.length ? (
        <p className="muted">{t("stores.noStaff")}</p>
      ) : (
        <ul className="list">
          {staff.data.map((m) => (
            <li key={m.userId}>
              <span className="grow">
                {m.user.name || "—"} <span className="small muted ltr">{m.user.phone}</span>
              </span>
              <span className="muted small">{t(`stores.roles.${m.role}`)}</span>
              <Button variant="ghost" onClick={() => setRemoving(m)}>
                {t("stores.remove")}
              </Button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="form"
        style={{ marginTop: 14, paddingTop: 14, borderTop: "1px solid var(--line)" }}
        onSubmit={(e) => {
          e.preventDefault();
          add.mutate();
        }}
      >
        <h2 className="small">{t("stores.addStaff")}</h2>
        <div className="form-row">
          <Field label={t("couriers.phone")}>
            <input type="tel" dir="ltr" required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </Field>
          <Field label={t("couriers.name")}>
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
        </div>
        <div className="row gap-8">
          <select aria-label={t("stores.role")} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as StaffMember["role"] })}>
            {(["owner", "manager", "cashier"] as const).map((r) => (
              <option key={r} value={r}>
                {t(`stores.roles.${r}`)}
              </option>
            ))}
          </select>
          <Button type="submit" variant="secondary" busy={add.isPending}>
            {t("stores.addStaff")}
          </Button>
        </div>
        {add.error && <p className="form-error">{error(add.error)}</p>}
      </form>

      <Dialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        title={t("stores.removeConfirm", { name: removing?.user.name || removing?.user.phone || "" })}
        footer={
          <>
            <Button variant="secondary" onClick={() => setRemoving(null)}>
              {t("app.cancel")}
            </Button>
            <Button variant="danger" busy={remove.isPending} onClick={() => removing && remove.mutate(removing.userId)}>
              {t("stores.remove")}
            </Button>
          </>
        }
      >
        {remove.error && <p className="form-error">{error(remove.error)}</p>}
      </Dialog>
    </Card>
  );
}

function Balance({ store }: { store: AdminStore }) {
  const { t, error, money } = useI18n();
  const toast = useToast();
  const invalidate = useInvalidate();
  const [open, setOpen] = useState(false);
  const currencies = Object.keys(store.balance).length ? (Object.keys(store.balance) as CurrencyCode[]) : [store.city.currency];
  const [f, setF] = useState({ currency: currencies[0]!, amount: "" as number | "" });
  const owed = store.balance[f.currency] ?? 0;
  const direction = owed >= 0 ? "to_store" : "from_store";

  const pay = useMutation({
    mutationFn: () => api(`/admin/stores/${store.id}/settlements`, { body: { direction, amount: f.amount, currency: f.currency } }),
    onSuccess: () => {
      invalidate();
      setOpen(false);
      setF({ ...f, amount: "" });
      toast(t("stores.paymentDone"));
    },
  });

  return (
    <Card
      title={t("stores.balance")}
      actions={
        Object.values(store.balance).some((v) => v) && (
          <Button variant="secondary" onClick={() => setOpen(true)}>
            {t("stores.payment")}
          </Button>
        )
      }
    >
      <div style={{ fontSize: 20, fontWeight: 700 }}>
        <BalanceCell balance={store.balance} />
      </div>
      <p className="small muted" style={{ marginBottom: 0 }}>
        + {t("stores.owesStore")} · − {t("stores.storeOwes")}
      </p>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={t("stores.payment")}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              {t("app.cancel")}
            </Button>
            <Button busy={pay.isPending} disabled={!f.amount} onClick={() => pay.mutate()}>
              {t("app.save")}
            </Button>
          </>
        }
      >
        <p style={{ margin: 0 }}>
          <strong>{direction === "to_store" ? t("stores.paymentTo") : t("stores.paymentFrom")}</strong>
          <br />
          <span className="muted">
            {owed >= 0 ? t("stores.owesStore") : t("stores.storeOwes")}: <span className="num">{money(Math.abs(owed), f.currency)}</span>
          </span>
        </p>
        <div className="form-row">
          <Field label={t("stores.amount")}>
            <MoneyInput value={f.amount} onChange={(v) => setF({ ...f, amount: v })} />
          </Field>
          {currencies.length > 1 && (
            <Field label={t("cities.currency")}>
              <select value={f.currency} onChange={(e) => setF({ ...f, currency: e.target.value as CurrencyCode })}>
                {currencies.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </Field>
          )}
        </div>
        <Button type="button" variant="ghost" onClick={() => setF({ ...f, amount: Math.abs(owed) })}>
          = {money(Math.abs(owed), f.currency)}
        </Button>
        {pay.error && <p className="form-error">{error(pay.error)}</p>}
      </Dialog>
    </Card>
  );
}

function Ledger({ store }: { store: AdminStore }) {
  const { t, money, num, date } = useI18n();
  const ledger = useQuery({ queryKey: ["admin", "ledger", store.id], queryFn: () => api<LedgerRow[]>(`/admin/stores/${store.id}/ledger`) });
  return (
    <Card title={t("stores.ledger")}>
      {ledger.error ? (
        <ErrorBox error={ledger.error} onRetry={() => ledger.refetch()} />
      ) : !ledger.data ? (
        <Loading />
      ) : !ledger.data.length ? (
        <Empty>{t("stores.noLedger")}</Empty>
      ) : (
        <div style={{ maxHeight: 520, overflowY: "auto" }}>
          <table>
            <thead>
              <tr>
                <th>{t("stores.date")}</th>
                <th>{t("stores.reason")}</th>
                <th className="end">{t("stores.amount")}</th>
              </tr>
            </thead>
            <tbody>
              {ledger.data.map((l) => {
                // From the venue's side: platform → store raises what Shaeen Adolt owes it.
                const sign = l.toParty === "store" && l.fromParty === "platform" ? 1 : l.fromParty === "store" && l.toParty === "platform" ? -1 : 0;
                return (
                  <tr key={l.id}>
                    <td className="num muted small">{date(l.createdAt, true)}</td>
                    <td>
                      {t(`reasons.${l.reason}`)}
                      {l.order && <span className="muted small"> · № {num(l.order.number)}</span>}
                      <div className="small muted with-icon">
                        {t(`parties.${l.fromParty}`)} <Icon name="arrow-right" /> {t(`parties.${l.toParty}`)}
                      </div>
                    </td>
                    <td className={`end num ${sign < 0 ? "danger" : sign > 0 ? "good" : "muted"}`}>
                      <bdi dir="ltr">
                      {sign < 0 ? "−" : sign > 0 ? "+" : ""}
                      {money(l.amount, l.currency)}
                      </bdi>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
