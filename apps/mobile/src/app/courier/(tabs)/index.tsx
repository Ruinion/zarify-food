import { formatDate, pollMs } from "@zarify/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiError, Btn, Card, Empty, Hint, Icon, type IconName, IconText, LoadError, Loading, Row, T, useMoney, useNum, useTheme } from "@zarify/app-kit";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Platform, RefreshControl, ScrollView, Text, View } from "react-native";
import { type CourierMe, type CourierOrder, useCourierMe, useLocationState } from "../../../lib/courier";
import type { User } from "../../../lib/api";
import { errorText, useT } from "../../../lib/i18n";
import { useAuth } from "../../../lib/state";
import { Hero } from "../../../ui/hero";

export default function Work() {
  const th = useTheme();
  const money = useMoney();
  const num = useNum();
  const { t, tr, start, rtl, locale } = useT();
  const qc = useQueryClient();
  const meQ = useCourierMe();
  const me = meQ.data;
  const denied = useLocationState((s) => s.denied);
  // Asks for "Always" location access: only iPhones offer it (on Android the service shares it while online).
  const foregroundOnly = useLocationState((s) => s.foregroundOnly) && Platform.OS === "ios";
  const offers = useQuery({
    queryKey: ["courier", "offers"],
    queryFn: () => api<CourierOrder[]>("/courier/offers"),
    enabled: !!me?.online && !me.activeOrders.length,
    refetchInterval: () => pollMs(5000),
  });
  const online = useMutation({
    mutationFn: (on: boolean) => api("/courier/online", { body: { online: on } }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["courier"] }),
  });
  const accept = useMutation({
    mutationFn: (id: string) => api<{ id: string }>(`/courier/orders/${id}/accept`, { method: "POST" }),
    onSuccess: async (o) => {
      await qc.invalidateQueries({ queryKey: ["courier"] });
      router.push({ pathname: "/courier/order/[id]", params: { id: o.id } });
    },
    onError: () => void qc.invalidateQueries({ queryKey: ["courier", "offers"] }),
  });
  const withdraw = useMutation({
    mutationFn: () => api<User>("/me/courier-application", { method: "DELETE" }),
    onSuccess: (u) => {
      useAuth.getState().setUser(u);
      qc.removeQueries({ queryKey: ["courier"] });
      router.replace("/");
    },
  });
  const skip = useMutation({
    mutationFn: (id: string) => api(`/courier/orders/${id}/decline`, { method: "POST" }),
    onSettled: () => void qc.invalidateQueries({ queryKey: ["courier", "offers"] }),
  });

  if (meQ.isLoading) return <Loading />;
  if (!me) return <LoadError busy={meQ.isFetching} onRetry={() => void meQ.refetch()} />;

  const km = (n: number) => t("courier.common.km", { n: num(n, 1) });
  const used = me.cashLimit ? Math.min(1, me.cashOnHand / me.cashLimit) : 0;
  const full = me.cashOnHand >= me.cashLimit;
  const docsTodo = me.documents?.missing.filter((k) => !me.documents!.pending.includes(k));

  return (
    <ScrollView
      refreshControl={<RefreshControl refreshing={meQ.isRefetching} onRefresh={() => void qc.invalidateQueries({ queryKey: ["courier"] })} />}
      contentContainerStyle={{ paddingBottom: 30 }}
    >
      <Hero>
        <Row style={{ justifyContent: "space-between" }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: "#fff", fontSize: 22, fontWeight: "800", textAlign: start }}>{me.user.name || me.user.phone}</Text>
            <Text style={{ color: "rgba(255,255,255,.88)", fontSize: 13, textAlign: start }}>
              {me.storeName ? t("courier.work.storeCourier", { name: me.storeName }) : "Shaeen Adolt"}
            </Text>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "rgba(255,255,255,.16)", borderRadius: 20, paddingVertical: 6, paddingHorizontal: 12 }}>
            <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: me.online ? "#3DDC84" : "rgba(255,255,255,.5)" }} />
            <Text style={{ color: "#fff", fontWeight: "700" }}>{me.online ? t("courier.work.online") : t("courier.work.offline")}</Text>
          </View>
        </Row>
        {me.status === "active" ? (
          <Btn
            kind={me.online ? "outline" : "accent"}
            title={me.online ? t("courier.work.goOffline") : t("courier.work.goOnline")}
            loading={online.isPending}
            disabled={me.online && !!me.activeOrders.length}
            onPress={() => online.mutate(!me.online)}
            style={{ marginTop: 16, ...(me.online ? { borderWidth: 0 } : null) }}
          />
        ) : null}
        {me.online && me.activeOrders.length ? (
          // Why the button above does nothing now.
          <Text style={{ color: "rgba(255,255,255,.9)", fontSize: 13, marginTop: 8, textAlign: "center" }}>{t("errors.courier_has_active_order")}</Text>
        ) : null}
        <View style={{ marginTop: 16 }}>
          <Row style={{ justifyContent: "space-between", flexWrap: "wrap", rowGap: 2 }}>
            <Text style={{ color: "rgba(255,255,255,.88)", fontSize: 13 }}>{t("courier.work.cashOnHand")}</Text>
            <Text style={{ color: "#fff", fontSize: 13, fontWeight: "700" }}>
              {money(me.cashOnHand, me.currency)} · {t("courier.work.cashLimit", { amount: money(me.cashLimit, me.currency) })}
            </Text>
          </Row>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: "rgba(255,255,255,.25)", marginTop: 6, overflow: "hidden" }}>
            <View style={{ width: `${used * 100}%`, height: 6, backgroundColor: used > 0.85 ? "#FF8A80" : th.accentLight }} />
          </View>
        </View>
      </Hero>

      {online.error ? <Hint icon="warning-circle" tone="warn" style={{ margin: 16, marginBottom: 0 }}>{errorText(t, (online.error as ApiError).code)}</Hint> : null}
      {accept.error ? <Hint icon="warning-circle" tone="warn" style={{ margin: 16, marginBottom: 0 }}>{errorText(t, (accept.error as ApiError).code)}</Hint> : null}
      {full ? <Hint icon="money" tone="warn" style={{ margin: 16, marginBottom: 0 }}>{t("courier.work.limitReached")}</Hint> : null}

      {me.status === "active" && docsTodo?.length ? (
        // An approved courier whose licence (or another document) has expired, or who needs one more: send it.
        <Hint icon="identification-card" tone="warn" style={{ margin: 16, marginBottom: 0 }}>{t(me.documents?.expired.length ? "courier.docs.renew" : "courier.docs.needed")}</Hint>
      ) : null}
      {me.status === "active" && me.bonuses.length ? (
        <Card style={{ marginTop: 14, backgroundColor: th.tint }}>
          {me.bonuses.map((b) => (
            <IconText key={b.id} icon={b.kind === "weather" ? "cloud-rain" : "lightning"} bold color={th.primaryDark} style={{ marginVertical: 2 }}>
              {t(`courier.bonus.${b.kind}`, { amount: money(b.amount, me.currency) })}
              {b.until ? ` · ${t("courier.bonus.until", { time: formatDate(b.until, locale, { date: false }) })}` : ""}
            </IconText>
          ))}
          <T size={12} style={{ marginTop: 4, color: th.primaryDark }}>{t("courier.bonus.hint")}</T>
        </Card>
      ) : null}

      {me.status === "pending" && me.documents ? (
        <DocsChecklist docs={me.documents} />
      ) : me.status !== "active" ? (
        <Empty
          icon="hourglass-medium"
          title={t("courier.work.pending")}
          text={t("courier.work.pendingHint")}
          action={
            me.status === "pending" && me.kind === "platform" ? (
              <Btn kind="secondary" title={t("apply.withdraw")} loading={withdraw.isPending} onPress={() => withdraw.mutate()} />
            ) : undefined
          }
        />
      ) : me.activeOrders.length ? (
        me.activeOrders.map((o) => (
          <Card key={o.id} style={{ marginTop: 14 }}>
            <T muted size={13}>{t("courier.work.activeOrder")}</T>
            <T bold size={20} style={{ marginVertical: 4 }}>{t("courier.order.title", { n: num(o.number) })}</T>
            <IconText icon="storefront">{o.store.name} · {tr(o.store.address)}</IconText>
            {o.address ? <IconText icon="map-pin" muted style={{ marginTop: 2 }}>{o.address.street}</IconText> : null}
            <Btn title={t("courier.work.open")} style={{ marginTop: 12 }} onPress={() => router.push({ pathname: "/courier/order/[id]", params: { id: o.id } })} />
          </Card>
        ))
      ) : !me.online ? (
        <Empty icon="moon" title={t("courier.work.offline")} text={t("courier.work.offlineHint")} />
      ) : (
        <>
          {denied ? <Hint icon="map-pin" style={{ margin: 16, marginBottom: 0 }}>{t("courier.work.locationOff")}</Hint> : null}
          {!denied && foregroundOnly ? <Hint icon="map-pin" style={{ margin: 16, marginBottom: 0 }}>{t("courier.location.foregroundOnly")}</Hint> : null}
          <T bold size={20} style={{ marginHorizontal: 16, marginTop: 18, marginBottom: 4 }}>{t("courier.work.offers")}</T>
          {offers.isLoading ? <Loading /> : null}
          {offers.data?.length === 0 ? <Empty icon="magnifying-glass" title={t("courier.work.waiting")} text={t("courier.work.waitingHint")} /> : null}
          {offers.data?.map((o) => (
            <Card key={o.id}>
              <Row style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
                <View style={{ flex: 1 }}>
                  <T bold size={17}>{o.store.name}</T>
                  <T muted size={13}>{tr(o.store.address)}</T>
                </View>
                <T bold size={17} style={{ color: th.primary, flexShrink: 0 }}>{t("courier.order.title", { n: num(o.number) })}</T>
              </Row>
              <Row gap={8} style={{ marginTop: 10, flexWrap: "wrap" }}>
                {o.distanceToStoreKm != null ? <Pill icon="moped" text={`${km(o.distanceToStoreKm)} ${t("courier.work.toStore")}`} /> : null}
                <Pill icon="flag-checkered" text={km(o.distanceKm)} />
                <Pill icon="receipt" text={t("courier.work.items", { n: num(o.items.length) })} />
                {o.bonus ? <Pill icon="lightning" text={t("courier.bonus.onOffer", { amount: money(o.bonus, o.currency) })} /> : null}
                {o.status === "ready" ? <Pill icon="check-circle" text={t("courier.order.ready")} /> : null}
              </Row>
              {o.address ? <IconText icon="map-pin" style={{ marginTop: 10 }}>{o.address.street}</IconText> : null}
              <Row style={{ justifyContent: "space-between", marginTop: 10 }}>
                <T muted style={{ flex: 1 }}>{o.payment === "cash" ? t("courier.work.collect") : ""}</T>
                <T bold style={{ flexShrink: 1, textAlign: rtl ? "left" : "right" }}>
                  {o.payment === "cash" ? money(o.total, o.currency) : ""}
                  {o.tip ? `  ·  ${t("courier.work.tip", { amount: money(o.tip, o.currency) })}` : ""}
                </T>
              </Row>
              {o.offerExpiresAt ? <Countdown until={o.offerExpiresAt} onEnd={() => void offers.refetch()} /> : null}
              <Row gap={8} style={{ marginTop: 12 }}>
                {o.offerExpiresAt ? (
                  <Btn
                    kind="secondary"
                    title={t("courier.work.skip")}
                    style={{ flex: 1 }}
                    loading={skip.isPending && skip.variables === o.id}
                    onPress={() => skip.mutate(o.id)}
                  />
                ) : null}
                <Btn
                  title={t("courier.work.accept")}
                  style={{ flex: 2 }}
                  disabled={o.payment === "cash" && me.cashOnHand + o.total - o.tip > me.cashLimit}
                  loading={accept.isPending && accept.variables === o.id}
                  onPress={() => accept.mutate(o.id)}
                />
              </Row>
            </Card>
          ))}
        </>
      )}
    </ScrollView>
  );
}

/** A Shaeen Adolt courier waiting for approval: which documents are still needed, sent back or being checked. */
function DocsChecklist({ docs }: { docs: NonNullable<CourierMe["documents"]> }) {
  const th = useTheme();
  const { t } = useT();
  const qc = useQueryClient();
  const withdraw = useMutation({
    mutationFn: () => api<User>("/me/courier-application", { method: "DELETE" }),
    onSuccess: (u) => {
      useAuth.getState().setUser(u);
      qc.removeQueries({ queryKey: ["courier"] });
      router.replace("/");
    },
  });
  const todo = docs.missing.filter((k) => !docs.pending.includes(k));
  return (
    <Card style={{ marginTop: 14 }}>
      <IconText icon="hourglass-medium" bold size={17}>{t("courier.work.pending")}</IconText>
      <T muted style={{ marginTop: 4, lineHeight: 21 }}>{todo.length ? t("courier.docs.pendingTodo") : t("courier.docs.pendingReview")}</T>
      <View style={{ marginTop: 10, gap: 6 }}>
        {[...new Set([...docs.missing, ...docs.pending])].map((k) => {
          const state = docs.rejected.includes(k) ? "rejected" : docs.pending.includes(k) ? "pending" : "missing";
          return (
            <IconText
              key={k}
              icon={state === "pending" ? "hourglass-medium" : state === "rejected" ? "warning-circle" : "camera"}
              iconColor={state === "rejected" ? th.danger : state === "pending" ? th.primary : th.muted}
            >
              {t(`courier.docs.kinds.${k}`)} · {t(`courier.docs.statuses.${state}`)}
            </IconText>
          );
        })}
      </View>
      <Btn icon="identification-card" title={todo.length ? t("courier.docs.upload") : t("courier.docs.open")} style={{ marginTop: 12 }} onPress={() => router.push("/courier/documents")} />
      <Btn kind="secondary" title={t("apply.withdraw")} loading={withdraw.isPending} style={{ marginTop: 8 }} onPress={() => withdraw.mutate()} />
    </Card>
  );
}

/** Seconds left on an offer made to this courier alone, with a shrinking bar. */
function Countdown({ until, onEnd }: { until: string; onEnd: () => void }) {
  const th = useTheme();
  const { t } = useT();
  const num = useNum();
  const end = new Date(until).getTime();
  const [now, setNow] = useState(Date.now());
  const [total] = useState(() => Math.max(1, end - Date.now()));
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const left = Math.max(0, end - now);
  useEffect(() => {
    if (left === 0) onEnd();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left === 0]);
  return (
    <View style={{ marginTop: 12 }}>
      <IconText icon="timer" bold size={13} color={left < 10_000 ? th.danger : th.primary}>
        {t("courier.work.offerFor", { s: num(Math.ceil(left / 1000)) })}
      </IconText>
      <View style={{ height: 4, borderRadius: 2, backgroundColor: th.control, marginTop: 6, overflow: "hidden" }}>
        <View style={{ height: 4, width: `${Math.min(100, (left / total) * 100)}%`, backgroundColor: left < 10_000 ? th.danger : th.primary }} />
      </View>
    </View>
  );
}

function Pill({ icon, text }: { icon: IconName; text: string }) {
  const th = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 5, maxWidth: "100%", backgroundColor: th.control, borderRadius: 10, paddingVertical: 5, paddingHorizontal: 9 }}>
      <Icon name={icon} size={15} color={th.muted} />
      <T size={13} style={{ flexShrink: 1 }}>{text}</T>
    </View>
  );
}
