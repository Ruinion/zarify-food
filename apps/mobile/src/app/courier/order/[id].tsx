import { formatDate } from "@zarify/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiError, Btn, Card, Empty, Hint, Icon, IconText, Li, Loading, PatternBg, Row, Sheet, SumRow, T, useMoney, useNum, useTheme } from "@zarify/app-kit";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { callThroughZarify } from "../../../lib/api";
import { type CourierOrder, useCourierMe } from "../../../lib/courier";
import { errorText, useT } from "../../../lib/i18n";
import { call, openMap } from "../../../lib/links";
import { useUnread } from "../../../lib/chat";
import { Map } from "../../../ui/map";

type Step = "arrived" | "pickup" | "deliver" | "fail";
const REASONS = ["noAnswer", "wrongAddress", "refused", "other"] as const;
/** Ways of travelling the router knows; anything else an admin typed is routed as a car. */
const VEHICLES = ["foot", "bike", "scooter", "car"];

export default function CourierOrder() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const th = useTheme();
  const money = useMoney();
  const num = useNum();
  const { t, tr, rtl, locale } = useT();
  const unread = useUnread().data?.orders ?? {};
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const me = useCourierMe();
  const [done, setDone] = useState<{ n: string; failed: boolean } | null>(null);
  const [sheet, setSheet] = useState<"confirm" | "fail" | null>(null);
  const callCustomer = useMutation({ mutationFn: () => callThroughZarify(id) });
  const o = me.data?.activeOrder?.id === id ? me.data.activeOrder : null;

  const act = useMutation({
    // A failed delivery sends its reason code too: "no answer" and "refused" count against the customer's cash orders.
    mutationFn: ({ step, reason, code }: { step: Step; reason?: string; code?: (typeof REASONS)[number] }) =>
      api(`/courier/orders/${id}/${step}`, { body: reason ? { reason, code } : {} }),
    onSuccess: async (_r, { step }) => {
      if ((step === "deliver" || step === "fail") && o) setDone({ n: num(o.number), failed: step === "fail" });
      setSheet(null);
      await qc.invalidateQueries({ queryKey: ["courier"] });
    },
  });
  const back = () => (router.canGoBack() ? router.back() : router.replace("/courier"));
  // The road from where the courier is to where they go next: the venue, then the customer. The position is
  // rounded to about 100 m, so the route is asked again only once they have moved that far.
  const here = me.data?.lat != null && me.data.lng != null ? `${me.data.lat.toFixed(3)},${me.data.lng.toFixed(3)}` : null;
  const target = o ? (o.status === "picked_up" ? o.address : o.store) : null;
  const leg = useQuery({
    queryKey: ["route", here, target?.lat, target?.lng, me.data?.vehicle],
    queryFn: () => api<{ road: boolean; points: [number, number][] }>(`/geo/route?from=${here}&to=${target!.lat},${target!.lng}${VEHICLES.includes(me.data?.vehicle ?? "") ? `&vehicle=${me.data!.vehicle}` : ""}`),
    enabled: !!here && !!target,
    staleTime: 5 * 60_000,
  });

  if (done) {
    return (
      <View style={{ flex: 1, paddingTop: insets.top, paddingBottom: insets.bottom + 16 }}>
        <Empty
          icon={done.failed ? "note-pencil" : "confetti"}
          title={done.failed ? t("courier.order.title", { n: done.n }) : t("courier.order.doneTitle")}
          text={done.failed ? t("courier.order.failedText", { n: done.n }) : t("courier.order.doneText", { n: done.n })}
          action={<Btn title={t("courier.order.toWork")} onPress={() => router.replace("/courier")} />}
        />
      </View>
    );
  }
  if (me.isLoading) return <Loading />;
  if (!o) {
    return (
      <View style={{ flex: 1, paddingTop: insets.top }}>
        <Empty icon="warning-circle" title={t("common.error")} action={<Btn kind="secondary" title={t("courier.order.toWork")} onPress={() => router.replace("/courier")} />} />
      </View>
    );
  }

  const toCustomer = o.status === "picked_up";
  const cash = o.payment === "cash";
  const time = (iso: string) => formatDate(iso, locale, { date: false });
  const a = o.address;
  const details = a
    ? [a.entrance && t("courier.order.entrance", { v: a.entrance }), a.floor && t("courier.order.floor", { v: a.floor }), a.flat && t("courier.order.flat", { v: a.flat }), a.intercom && t("courier.order.intercom", { v: a.intercom })]
        .filter(Boolean)
        .join(", ")
    : "";
  const busy = (s: Step) => act.isPending && act.variables?.step === s;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
        <View style={{ padding: 16, paddingTop: insets.top + 10, borderBottomLeftRadius: 26, borderBottomRightRadius: 26, overflow: "hidden" }}>
          <PatternBg />
          <Pressable accessibilityRole="button" accessibilityLabel={t("common.back")} onPress={back} style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: "rgba(255,255,255,.16)", alignItems: "center", justifyContent: "center" }}>
            <Icon name="caret-left" size={20} color="#fff" />
          </Pressable>
          <Text style={{ color: "#fff", fontSize: 26, fontWeight: "800", marginTop: 12, textAlign: rtl ? "right" : "left" }}>{t("courier.order.title", { n: num(o.number) })}</Text>
          <Row gap={5} style={{ marginTop: 14 }}>
            {[t("courier.order.stepStore"), t("courier.order.stepCustomer"), t("courier.order.stepDone")].map((label, i) => {
              const on = i === 0 || (i === 1 && toCustomer);
              return (
                <View key={label} style={{ flex: 1 }}>
                  <View style={{ height: 5, borderRadius: 3, backgroundColor: on ? th.accent : "rgba(255,255,255,.3)" }} />
                  <Text style={{ color: on ? "#fff" : "rgba(255,255,255,.65)", fontSize: 12, marginTop: 5, textAlign: rtl ? "right" : "left" }}>{label}</Text>
                </View>
              );
            })}
          </Row>
        </View>

        <Card style={{ marginTop: 12, padding: 0, overflow: "hidden" }}>
          <Map
            height={200}
            city={o.cityId}
            fit
            center={toCustomer && a ? { lat: a.lat, lng: a.lng } : { lat: o.store.lat, lng: o.store.lng }}
            markers={[
              { id: "store", lat: o.store.lat, lng: o.store.lng, icon: "fork-knife", label: o.store.name },
              ...(a ? [{ id: "home", lat: a.lat, lng: a.lng, icon: "house" as const, label: a.street }] : []),
              ...(me.data?.lat != null && me.data.lng != null ? [{ id: "me", lat: me.data.lat, lng: me.data.lng, icon: "moped" as const, label: t("courier.order.you") }] : []),
            ]}
            line={a && !o.route ? [{ lat: o.store.lat, lng: o.store.lng }, { lat: a.lat, lng: a.lng }] : undefined}
            roads={[
              ...(leg.data?.road ? [{ id: "leg", points: leg.data.points.map(([lat, lng]) => ({ lat, lng })) }] : []),
              // Venue → customer: what comes next before pickup, the way to go after it (unless the leg above covers it).
              ...(o.route && !(toCustomer && leg.data?.road) ? [{ id: "route", points: o.route.map(([lat, lng]) => ({ lat, lng })), dim: !toCustomer }] : []),
            ]}
          />
        </Card>

        {act.error ? <Hint icon="warning-circle" tone="warn" style={{ margin: 16, marginBottom: 0 }}>{errorText(t, (act.error as ApiError).code)}</Hint> : null}

        {!toCustomer ? (
          <>
            <Card style={{ marginTop: 12 }}>
              <T muted size={13}>{t("courier.order.store")}</T>
              <T bold size={19} style={{ marginTop: 2 }}>{o.store.name}</T>
              <T muted>{tr(o.store.address)}</T>
              <Row gap={8} style={{ marginTop: 12 }}>
                <Btn kind="secondary" style={{ flex: 1, paddingVertical: 12 }} icon="navigation-arrow" title={t("courier.common.route")} onPress={() => openMap(o.store.lat, o.store.lng)} />
                <Btn
                  kind="secondary"
                  style={{ flex: 1, paddingVertical: 12 }}
                  icon="chat-circle-dots" title={`${t("chat.customer")}${unread[o.id] ? ` · ${unread[o.id]}` : ""}`}
                  onPress={() => router.push({ pathname: "/chat/[id]", params: { id: o.id } })}
                />
              </Row>
              <View style={{ marginTop: 12, padding: 12, borderRadius: 14, backgroundColor: o.status === "ready" ? "#E6F6EC" : th.newOrderBg }}>
                <IconText icon={o.status === "ready" ? "check-circle" : "chef-hat"} bold color={o.status === "ready" ? "#1F7A3A" : th.newOrderText}>
                  {o.status === "ready" ? t("courier.order.ready") : t("courier.order.cooking")}
                </IconText>
                {o.courierArrivedAt ? <T muted size={13}>{t("courier.order.arrivedAt", { time: time(o.courierArrivedAt) })}</T> : null}
              </View>
            </Card>
            <Items o={o} />
            <View style={{ padding: 16, gap: 8 }}>
              {!o.courierArrivedAt ? <Btn kind="secondary" icon="map-pin" title={t("courier.order.arrived")} loading={busy("arrived")} onPress={() => act.mutate({ step: "arrived" })} /> : null}
              <Btn icon="package" title={t("courier.order.pickedUp")} disabled={o.status !== "ready"} loading={busy("pickup")} onPress={() => act.mutate({ step: "pickup" })} />
              {o.status !== "ready" && !o.courierArrivedAt ? <T muted size={13} style={{ textAlign: "center" }}>{t("courier.order.waitHint")}</T> : null}
            </View>
          </>
        ) : (
          <>
            <Card style={{ marginTop: 12 }}>
              <T muted size={13}>{t("courier.order.customer")}</T>
              <T bold size={19} style={{ marginTop: 2 }}>{o.customer?.name || o.customer?.phone || t("courier.order.customer")}</T>
              {a ? <IconText icon="map-pin" style={{ marginTop: 6 }}>{a.street}</IconText> : null}
              {details ? <T muted>{details}</T> : null}
              {o.leaveAtDoor ? <IconText icon="door-open" style={{ marginTop: 6 }}>{t("courier.order.leaveAtDoor")}</IconText> : null}
              {o.comment || a?.comment ? <IconText icon="chat-circle-dots" style={{ marginTop: 6 }}>{[a?.comment, o.comment].filter(Boolean).join(" · ")}</IconText> : null}
              <Row gap={8} style={{ marginTop: 12 }}>
                {o.canCall ? (
                  // Shaeen Adolt's number rings the courier, then connects them: neither sees the other's number.
                  <Btn kind="secondary" style={{ flex: 1, paddingVertical: 12 }} icon="phone" title={t("courier.common.call")} loading={callCustomer.isPending} onPress={() => callCustomer.mutate()} />
                ) : o.customer?.phone ? (
                  <Btn kind="secondary" style={{ flex: 1, paddingVertical: 12 }} icon="phone" title={t("courier.common.call")} onPress={() => call(o.customer!.phone!)} />
                ) : null}
                {a ? <Btn kind="secondary" style={{ flex: 1, paddingVertical: 12 }} icon="navigation-arrow" title={t("courier.common.route")} onPress={() => openMap(a.lat, a.lng)} /> : null}
              </Row>
              {callCustomer.isSuccess ? <Hint icon="phone" style={{ marginTop: 8 }}>{t("courier.order.calling")}</Hint> : null}
              {callCustomer.error ? <Hint icon="warning-circle" tone="warn" style={{ marginTop: 8 }}>{errorText(t, (callCustomer.error as ApiError).code)}</Hint> : null}
              <Btn
                kind="secondary"
                style={{ marginTop: 8, paddingVertical: 12 }}
                icon="chat-circle-dots" title={`${t("chat.writeCustomer")}${unread[o.id] ? ` · ${unread[o.id]}` : ""}`}
                onPress={() => router.push({ pathname: "/chat/[id]", params: { id: o.id } })}
              />
            </Card>
            {cash ? (
              <Card>
                <Row style={{ justifyContent: "space-between" }}>
                  <IconText icon="money" bold size={17}>{t("courier.order.collect")}</IconText>
                  <T bold size={22} style={{ color: th.primary }}>{money(o.total, o.currency)}</T>
                </Row>
                {o.tip ? <T muted size={13}>{t("courier.order.tipIncluded", { amount: money(o.tip, o.currency) })}</T> : null}
                <T style={{ marginTop: 6 }}>
                  {o.changeFrom && o.changeFrom > o.total
                    ? t("courier.order.changeFrom", { from: money(o.changeFrom, o.currency), change: money(o.changeFrom - o.total, o.currency) })
                    : t("courier.order.noChange")}
                </T>
              </Card>
            ) : null}
            <Items o={o} />
            <View style={{ padding: 16, gap: 8 }}>
              <Btn icon="check-circle" title={t("courier.order.delivered")} onPress={() => setSheet("confirm")} />
              <Btn kind="danger" title={t("courier.order.problem")} onPress={() => setSheet("fail")} />
            </View>
          </>
        )}
      </ScrollView>

      <Sheet visible={sheet === "confirm"} onClose={() => setSheet(null)}>
        <View style={{ paddingHorizontal: 18, paddingBottom: 16, gap: 8 }}>
          <T bold size={22}>{t("courier.order.confirmTitle")}</T>
          {cash ? <T muted>{t("courier.order.confirmText", { amount: money(o.total, o.currency) })}</T> : null}
          <Btn title={t("courier.order.confirm")} loading={busy("deliver")} onPress={() => act.mutate({ step: "deliver" })} style={{ marginTop: 6 }} />
          <Btn kind="secondary" title={t("courier.common.cancel")} onPress={() => setSheet(null)} />
        </View>
      </Sheet>
      <Sheet visible={sheet === "fail"} onClose={() => setSheet(null)}>
        <View style={{ paddingHorizontal: 18, paddingBottom: 12 }}>
          <T bold size={22}>{t("courier.order.failTitle")}</T>
          <T muted style={{ marginVertical: 8 }}>{t("courier.order.failText")}</T>
          {REASONS.map((r, i) => (
            <Li key={r} title={t(`courier.order.reasons.${r}`)} onPress={() => act.mutate({ step: "fail", reason: t(`courier.order.reasons.${r}`), code: r })} last={i === REASONS.length - 1} />
          ))}
        </View>
      </Sheet>
    </View>
  );
}

function Items({ o }: { o: CourierOrder }) {
  const { t, tr } = useT();
  return (
    <Card>
      <T bold size={17} style={{ marginBottom: 4 }}>{t("courier.order.items")}</T>
      {o.items.map((i) => (
        <SumRow key={i.id} label={i.options?.length ? `${tr(i.name)} (${i.options.map((x) => tr(x.name)).join(", ")})` : tr(i.name)} value={i.unit === "kg" ? `${i.quantity} kg` : `× ${i.quantity}`} />
      ))}
    </Card>
  );
}
