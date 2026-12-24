"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import type { CurrencyCode, LocalizedText } from "@zarify/shared";
import { Badge, Button, Dialog, Empty, ErrorBox, Field, Loading, MoneyInput, Switch } from "@/components/ui";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useCities, useCouriers, useStores } from "@/lib/queries";
import { useToast } from "@/lib/toast";

/** Vehicle codes couriers pick when they apply in the app; admins may also type anything. */
const VEHICLES = ["foot", "bike", "scooter", "car"];
import type { AdminCourier } from "@/lib/types";

const FILTERS = ["all", "pending", "platform", "store"] as const;
type Filter = (typeof FILTERS)[number];
const STATUS_TONE = { pending: "warn", active: "good", blocked: "bad" } as const;

export default function CouriersPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Couriers />
    </Suspense>
  );
}

function Couriers() {
  const { t, money, num, loc } = useI18n();
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const filter = (FILTERS.includes(params.get("filter") as Filter) ? params.get("filter") : "all") as Filter;
  const couriers = useCouriers();
  const [editing, setEditing] = useState<AdminCourier | "new" | null>(null);
  const [handIn, setHandIn] = useState<AdminCourier | null>(null);
  const save = useSaveCourier();

  const rows = (couriers.data ?? []).filter((c) => (filter === "all" ? true : filter === "pending" ? c.status === "pending" : c.kind === filter));

  return (
    <div className="stack">
      <div className="page-head">
        <h1>{t("couriers.title")}</h1>
        <Button onClick={() => setEditing("new")}>{t("couriers.add")}</Button>
      </div>
      <div className="tabs" role="group" aria-label={t("couriers.title")}>
        {FILTERS.map((f) => (
          <button key={f} type="button" aria-pressed={filter === f} onClick={() => router.replace(f === "all" ? path : `${path}?filter=${f}`)}>
            {t(`couriers.filter.${f}`)}
          </button>
        ))}
      </div>

      {couriers.error ? (
        <ErrorBox error={couriers.error} onRetry={() => couriers.refetch()} />
      ) : !couriers.data ? (
        <Loading />
      ) : !rows.length ? (
        <Empty>{t("couriers.empty")}</Empty>
      ) : (
        <div className="table-wrap">
          <table className="dense">
            <thead>
              <tr>
                <th>{t("couriers.name")}</th>
                <th>{t("couriers.kind")}</th>
                <th>{t("couriers.status")}</th>
                <th className="end" title={t("couriers.ratingHint")}>
                  {t("couriers.rating")}
                </th>
                <th className="end">{t("couriers.activeOrders")}</th>
                <th className="end">{t("couriers.cash")}</th>
                <th className="end">{t("couriers.owed")}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.userId}>
                  <td>
                    <Link href={`/admin/couriers/${c.userId}`}>{c.user.name || <span className="ltr">{c.user.phone}</span>}</Link>
                    <div className="small muted ltr">{c.user.phone}</div>
                  </td>
                  <td style={{ minWidth: 140 }}>
                    {c.kind === "platform" ? t("couriers.platform") : c.store?.name}
                    <div className="small muted">
                      {c.city ? loc(c.city.name) : t("couriers.anyCity")}
                      {c.zone && ` · ${loc(c.zone.name)}`}
                      {c.vehicle && ` · ${VEHICLES.includes(c.vehicle) ? t(`couriers.vehicles.${c.vehicle}`) : c.vehicle}`}
                    </div>
                  </td>
                  <td>
                    <div className="row wrap" style={{ gap: 4 }}>
                      <Badge tone={STATUS_TONE[c.status]}>{t(`couriers.statuses.${c.status}`)}</Badge>
                      {c.status === "active" && <Badge tone={c.online ? "info" : "neutral"}>{c.online ? t("couriers.online") : t("couriers.offline")}</Badge>}
                      <DocBadges docs={c.documents} />
                    </div>
                  </td>
                  <td className="end num">
                    {c.ratingCount ? (
                      <>
                        {num(c.rating)}
                        <div className="small muted">{t("couriers.ratings", { n: num(c.ratingCount) })}</div>
                      </>
                    ) : (
                      <span className="muted">—</span>
                    )}
                    {c.offers.total > 0 && <div className="small muted">{t("couriers.skips", { pct: num(Math.round((c.offers.skipped / c.offers.total) * 100)) })}</div>}
                  </td>
                  <td className="end num">{num(c.activeOrders)}</td>
                  <td className="end num">
                    {c.openCash.length ? c.openCash.map((x) => <div key={x.currency}>{money(x.amount, x.currency)}</div>) : <span className="muted">—</span>}
                    {c.cashLimit != null && (
                      <div className="small muted" style={{ whiteSpace: "nowrap" }} title={t("couriers.cashLimit")}>
                        / {c.city ? money(c.cashLimit, c.city.currency) : num(c.cashLimit / 100)}
                      </div>
                    )}
                  </td>
                  <td className="end num">
                    {c.owed.some((x) => x.amount > 0) ? c.owed.filter((x) => x.amount > 0).map((x) => <div key={x.currency}>{money(x.amount, x.currency)}</div>) : <span className="muted">—</span>}
                  </td>
                  <td className="end">
                    <div className="row gap-8" style={{ justifyContent: "flex-end" }}>
                      {c.status === "pending" &&
                        (c.documents && c.documents.missing + c.documents.pending + c.documents.expired > 0 ? (
                          // A Shaeen Adolt courier is approved only once their documents are: review them first.
                          <Link className="btn btn-secondary" href={`/admin/couriers/${c.userId}`}>
                            {t("couriers.checkDocs")}
                          </Link>
                        ) : (
                          <Button busy={save.isPending && save.variables?.userId === c.userId} onClick={() => save.mutate({ userId: c.userId, body: { status: "active" }, done: t("couriers.approved") })}>
                            {t("couriers.approve")}
                          </Button>
                        ))}
                      {c.kind === "platform" && c.openCash.length > 0 && (
                        <Button variant="secondary" onClick={() => setHandIn(c)}>
                          {t("couriers.handIn")}
                        </Button>
                      )}
                      <Button variant="ghost" onClick={() => setEditing(c)}>
                        {t("app.edit")}
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {save.error && <ErrorBox error={save.error} />}

      {editing && <CourierDialog courier={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
      {handIn && <HandInDialog courier={handIn} onClose={() => setHandIn(null)} />}
    </div>
  );
}

/** What is left to check in a Shaeen Adolt courier's documents. */
export function DocBadges({ docs }: { docs: AdminCourier["documents"] }) {
  const { t, num } = useI18n();
  if (!docs) return null;
  return (
    <>
      {docs.pending > 0 && <Badge tone="warn">{t("couriers.docs.toReview", { n: num(docs.pending) })}</Badge>}
      {docs.missing > 0 && <Badge tone="neutral">{t("couriers.docs.missingN", { n: num(docs.missing) })}</Badge>}
      {docs.expired > 0 && <Badge tone="bad">{t("couriers.docs.expiredN", { n: num(docs.expired) })}</Badge>}
    </>
  );
}

function useSaveCourier() {
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: (v: { userId: string | null; body: Record<string, unknown>; done: string }) =>
      v.userId ? api(`/admin/couriers/${v.userId}`, { method: "PATCH", body: v.body }) : api("/admin/couriers", { body: v.body }),
    onSuccess: (_, v) => {
      qc.invalidateQueries({ queryKey: ["admin"] });
      toast(v.done);
    },
  });
}

function CourierDialog({ courier, onClose }: { courier: AdminCourier | null; onClose: () => void }) {
  const { t, error, loc } = useI18n();
  const stores = useStores();
  const cities = useCities();
  const save = useSaveCourier();
  const [f, setF] = useState({
    name: courier?.user.name ?? "",
    phone: courier?.user.phone ?? "+",
    kind: courier?.kind ?? ("platform" as "platform" | "store"),
    storeId: courier?.store?.id ?? "",
    cityId: courier?.city?.id ?? "",
    zoneId: courier?.zone?.id ?? "",
    status: courier?.status ?? ("active" as AdminCourier["status"]),
    vehicle: courier?.vehicle ?? "",
    cashLimit: (courier?.ownCashLimit ?? "") as number | "",
  });
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  // Zones of the courier's city, to assign them one.
  const zones = useQuery({
    queryKey: ["admin", "zones", f.cityId],
    queryFn: () => api<{ id: string; name: LocalizedText; active: boolean }[]>(`/admin/cities/${f.cityId}/zones`),
    enabled: !!courier && f.kind === "platform" && !!f.cityId,
  });
  const limitCurrency =
    f.kind === "store" ? stores.data?.find((s) => s.id === f.storeId)?.city.currency : cities.data?.find((c) => c.id === f.cityId)?.currency;

  function submit(e: FormEvent) {
    e.preventDefault();
    const body: Record<string, unknown> = {
      name: f.name.trim(),
      kind: f.kind,
      storeId: f.kind === "store" ? f.storeId : null,
      ...(f.kind === "platform" && f.cityId ? { cityId: f.cityId } : {}),
      ...(courier && f.kind === "platform" ? { zoneId: f.zoneId || null } : {}),
      // A new one starts as the server says: Shaeen Adolt's wait for their documents, a venue's own work at once.
      ...(courier ? { status: f.status } : {}),
      vehicle: f.vehicle.trim(),
      cashLimit: f.cashLimit || null,
    };
    if (!courier) {
      body.phone = f.phone.replace(/[\s()-]/g, "");
      if (body.storeId === null) delete body.storeId;
    }
    save.mutate({ userId: courier?.userId ?? null, body, done: t("app.saved") }, { onSuccess: onClose });
  }

  return (
    <Dialog open onClose={onClose} title={courier ? `${t("couriers.edit")}: ${courier.user.name}` : t("couriers.add")}>
      <form className="form" onSubmit={submit}>
        <div className="form-row">
          <Field label={t("couriers.name")}>
            <input required value={f.name} onChange={(e) => set("name", e.target.value)} />
          </Field>
          <Field label={t("couriers.phone")}>
            <input type="tel" dir="ltr" required disabled={!!courier} value={f.phone} onChange={(e) => set("phone", e.target.value)} />
          </Field>
        </div>
        <div className="form-row">
          <Field label={t("couriers.kind")}>
            <select value={f.kind} onChange={(e) => set("kind", e.target.value as "platform" | "store")}>
              <option value="platform">{t("couriers.platform")}</option>
              <option value="store">{t("couriers.store")}</option>
            </select>
          </Field>
          {f.kind === "platform" && (
            <Field label={t("couriers.city")} hint={t("couriers.cityHint")}>
              <select required={!courier || !!courier.city} value={f.cityId} onChange={(e) => setF((x) => ({ ...x, cityId: e.target.value, zoneId: "" }))}>
                <option value="" disabled={!!courier?.city || !courier}>
                  {t("couriers.anyCity")}
                </option>
                {cities.data?.map((c) => (
                  <option key={c.id} value={c.id}>
                    {loc(c.name)} · {c.currency}
                  </option>
                ))}
              </select>
            </Field>
          )}
          {f.kind === "store" && (
            <Field label={t("couriers.storeLabel")}>
              <select required value={f.storeId} onChange={(e) => set("storeId", e.target.value)}>
                <option value="" disabled>
                  —
                </option>
                {stores.data?.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
        </div>
        <div className="form-row">
          {courier && <Field label={t("couriers.status")}>
            <select value={f.status} onChange={(e) => set("status", e.target.value as AdminCourier["status"])}>
              {(["pending", "active", "blocked"] as const).map((s) => (
                <option key={s} value={s}>
                  {t(`couriers.statuses.${s}`)}
                </option>
              ))}
            </select>
          </Field>}
          <Field label={t("couriers.vehicle")} hint={t("couriers.vehicleHint")}>
            <select value={f.vehicle} onChange={(e) => set("vehicle", e.target.value)}>
              <option value="">—</option>
              {VEHICLES.map((v) => (
                <option key={v} value={v}>
                  {t(`couriers.vehicles.${v}`)}
                </option>
              ))}
              {f.vehicle && !VEHICLES.includes(f.vehicle) && <option value={f.vehicle}>{f.vehicle}</option>}
            </select>
          </Field>
        </div>
        {courier && f.kind === "platform" && !!f.cityId && !!zones.data?.length && (
          <Field label={t("couriers.zone")} hint={t("couriers.zoneHint")}>
            <select value={f.zoneId} onChange={(e) => set("zoneId", e.target.value)}>
              <option value="">{t("couriers.anyZone")}</option>
              {zones.data.map((z) => (
                <option key={z.id} value={z.id}>
                  {loc(z.name)}
                  {!z.active ? ` · ${t("couriers.zoneOff")}` : ""}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label={`${t("couriers.cashLimit")}${limitCurrency ? `, ${limitCurrency}` : ""}`} hint={t("couriers.cashLimitHint")}>
          <MoneyInput value={f.cashLimit} onChange={(v) => set("cashLimit", v)} />
        </Field>
        {!courier && f.kind === "platform" && <p className="muted small" style={{ margin: 0 }}>{t("couriers.newHint")}</p>}
        {save.error && <p className="form-error">{error(save.error)}</p>}
        <div className="dialog-foot">
          <Button type="button" variant="secondary" onClick={onClose}>
            {t("app.cancel")}
          </Button>
          <Button type="submit" busy={save.isPending}>
            {t("app.save")}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function HandInDialog({ courier, onClose }: { courier: AdminCourier; onClose: () => void }) {
  const { t, error, money } = useI18n();
  const qc = useQueryClient();
  const toast = useToast();
  const cash = useQuery({
    queryKey: ["admin", "courier-cash", courier.userId],
    queryFn: () => api<{ amount: number; entries: { id: string; currency: CurrencyCode }[] }>(`/admin/couriers/${courier.userId}/cash`),
  });
  const currency = cash.data?.entries[0]?.currency;
  const amount = cash.data && currency ? money(cash.data.amount, currency) : "";
  // Shaeen Adolt may pay the courier's earnings out of this cash: they keep that part and hand in the rest.
  const owed = courier.owed.find((x) => x.currency === currency)?.amount ?? 0;
  const canPay = Math.min(owed, cash.data?.amount ?? 0);
  const [keep, setKeep] = useState(false);
  const payout = keep && canPay > 0 ? canPay : 0;
  const m = useMutation({
    mutationFn: () => api(`/admin/couriers/${courier.userId}/hand-in`, { body: { amount: cash.data!.amount, ...(payout ? { payout } : {}) } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin"] });
      toast(t("couriers.handInDone", { amount }));
      onClose();
    },
  });
  return (
    <Dialog
      open
      onClose={onClose}
      title={amount ? t("couriers.handInTitle", { amount, name: courier.user.name }) : t("couriers.handIn")}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t("app.cancel")}
          </Button>
          <Button busy={m.isPending} disabled={!cash.data?.amount} onClick={() => m.mutate()}>
            {t("couriers.handIn")}
          </Button>
        </>
      }
    >
      {cash.error ? (
        <ErrorBox error={cash.error} />
      ) : !cash.data ? (
        <Loading />
      ) : (
        <div className="stack" style={{ gap: 12 }}>
          <p style={{ margin: 0 }}>{t("couriers.handInText", { n: cash.data.entries.length })}</p>
          {canPay > 0 && currency && (
            <>
              <span className="row gap-8">
                <Switch label={t("couriers.payFromCash", { amount: money(canPay, currency) })} checked={keep} onChange={setKeep} />
                <span>{t("couriers.payFromCash", { amount: money(canPay, currency) })}</span>
              </span>
              {keep && <p className="muted small" style={{ margin: 0 }}>{t("couriers.handsInRest", { amount: money(cash.data.amount - canPay, currency) })}</p>}
            </>
          )}
        </div>
      )}
      {m.error && <p className="form-error">{error(m.error)}</p>}
    </Dialog>
  );
}
