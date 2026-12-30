import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ACTIVE_STATUSES, formatDate, trackingSteps, pollMs } from "@zarify/shared";
import { api, type ApiError, callThroughZarify, type Order } from "../../lib/api";
import { etaWindow } from "../../lib/geo";
import { errorText, useT } from "../../lib/i18n";
import { useUnread } from "../../lib/chat";
import { closedBecause, repeatOrder, statusTitle } from "../../lib/orders";
import { Bar, Btn, Card, DRAG_CLOSES_KEYBOARD, Field, Hint, Icon, IconBtn, Li, LoadError, Loading, Opt, Row, Sheet, SumRow, T, useMoney, useNum, useTheme } from "@zarify/app-kit";
import { Hero } from "../../ui/hero";
import { Map } from "../../ui/map";
import { useQtyLabel } from "../../ui/parts";

export default function Track() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const th = useTheme();
  const money = useMoney();
  const num = useNum();
  const qtyLabel = useQtyLabel();
  const { t, tr, sep, locale, start } = useT();
  const unread = useUnread().data?.orders ?? {};
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const [cancelOpen, setCancelOpen] = useState(false);
  // Shaeen Adolt's number rings the customer, then connects them with the courier.
  const callCourier = useMutation({ mutationFn: () => callThroughZarify(id) });
  const [rateOpen, setRateOpen] = useState(false);
  const q = useQuery({
    queryKey: ["order", id],
    queryFn: () => api<Order>(`/orders/${id}`),
    // Poll while the order is moving; realtime updates over WebSocket come later.
    refetchInterval: (query) => (query.state.data && !ACTIVE_STATUSES.includes(query.state.data.status) ? false : pollMs(5000)),
  });
  const o = q.data;
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["order", id] });
    void qc.invalidateQueries({ queryKey: ["orders"] });
  };
  const cancel = useMutation({ mutationFn: (reason: string) => api<Order>(`/orders/${id}/cancel`, { body: { reason } }), onSuccess: () => { setCancelOpen(false); refresh(); } });

  // Ask for a rating once, when the order arrives.
  const [asked, setAsked] = useState(false);
  useEffect(() => {
    if (o?.status === "delivered" && !o.rating && !asked) {
      setAsked(true);
      setTimeout(() => setRateOpen(true), 700);
    }
  }, [o?.status, o?.rating, asked]);

  const repeat = useMutation({ mutationFn: (x: Order) => repeatOrder(x) });

  if (!o) {
    const missing = (q.error as ApiError | null)?.code === "order_not_found";
    return (
      <View style={{ flex: 1 }}>
        <Bar />
        {q.isLoading ? <Loading /> : <LoadError title={missing ? t("errors.order_not_found") : undefined} busy={q.isFetching} onRetry={missing ? undefined : () => void q.refetch()} />}
      </View>
    );
  }

  const steps = trackingSteps(o.fulfillment);
  const idx = steps.indexOf(o.status);
  const at = (s: string) => o.events.find((e) => e.to === s)?.createdAt;
  const time = (iso?: string) => (iso ? formatDate(iso, locale, { date: false }) : "");
  const active = ACTIVE_STATUSES.includes(o.status);
  const [etaA] = etaWindow(o.distanceKm);
  const eta = o.scheduledFor ? time(o.scheduledFor) : time(new Date(new Date(o.createdAt).getTime() + (etaA + 8) * 60_000).toISOString());
  const why = closedBecause(t, o);
  const cancelled = o.status === "cancelled" || o.status === "rejected" || o.status === "failed_delivery";
  const arrived = at("delivered");
  // Under the status: when it will come, when it came, or why it won't.
  const note = active ? t("order.eta", { time: eta }) : arrived ? formatDate(arrived, locale) : cancelled ? why : null;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
        <Hero>
          <Row style={{ justifyContent: "space-between" }}>
            <IconBtn onDark icon="caret-left" label={t("common.back")} onPress={() => (router.canGoBack() ? router.back() : router.replace("/orders"))} />
            <IconBtn onDark icon="x" label={t("common.close")} onPress={() => router.navigate("/")} />
          </Row>
          <Text style={{ color: "#fff", fontSize: 26, fontWeight: "800", marginTop: 14, marginBottom: 4, textAlign: start }}>{statusTitle(t, o)}</Text>
          {note ? <Text style={{ color: "rgba(255,255,255,.9)", fontSize: 15, textAlign: start }}>{note}</Text> : null}
          {!cancelled ? (
            <Row gap={5} style={{ marginTop: 16 }}>
              {steps.map((s, i) => <View key={s} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: i <= idx ? th.accentLight : "rgba(255,255,255,.3)" }} />)}
            </Row>
          ) : null}
        </Hero>

        {o.fulfillment === "delivery" && active && o.address ? (
          <Card style={{ marginTop: 12, paddingHorizontal: 0, paddingVertical: 0, overflow: "hidden" }}>
            <Map
              height={220}
              city={o.cityId}
              fit
              center={{ lat: o.address.lat, lng: o.address.lng }}
              markers={[
                { id: "store", lat: o.store.lat, lng: o.store.lng, icon: "fork-knife", label: o.store.name },
                { id: "home", lat: o.address.lat, lng: o.address.lng, icon: "house", label: o.address.street },
                ...(o.courier?.location ? [{ id: "courier", lat: o.courier.location.lat, lng: o.courier.location.lng, icon: "moped" as const, label: o.courier.user.name }] : []),
              ]}
              roads={o.route ? [{ id: "route", points: o.route.map(([lat, lng]) => ({ lat, lng })) }] : undefined}
            />
          </Card>
        ) : null}

        {o.courier && o.fulfillment === "delivery" && active ? (
          <Card style={{ marginTop: 12 }}>
            <Row>
              <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: th.tint, alignItems: "center", justifyContent: "center" }}><Icon name="moped" size={26} weight="duotone" color={th.primary} /></View>
              <View style={{ flex: 1 }}>
                <T bold>{o.courier.user.name}</T>
                <T muted size={13}>{o.courier.location ? t("order.courier") : `${t("order.courier")} · ${t("order.noLocation")}`}</T>
              </View>
            </Row>
            <Btn
              kind="secondary"
              style={{ marginTop: 12 }}
              icon="chat-circle-dots" title={`${t("chat.writeCourier")}${unread[o.id] ? ` · ${num(unread[o.id]!)}` : ""}`}
              onPress={() => router.push({ pathname: "/chat/[id]", params: { id: o.id } })}
            />
            {o.canCall ? (
              <Btn kind="secondary" style={{ marginTop: 8 }} icon="phone" title={t("order.callCourier")} loading={callCourier.isPending} onPress={() => callCourier.mutate()} />
            ) : null}
            {callCourier.isSuccess ? <Hint icon="phone" style={{ marginTop: 8 }}>{t("order.calling")}</Hint> : null}
            {callCourier.error ? <Hint icon="warning-circle" tone="warn" style={{ marginTop: 8 }}>{errorText(t, (callCourier.error as ApiError).code)}</Hint> : null}
          </Card>
        ) : null}

        {!cancelled ? (
          <Card style={{ marginTop: 12 }}>
            {steps.map((s, i) => (
              <Row key={s} style={{ alignItems: "stretch" }}>
                {/* The dot of each step, and the line to the next one: coloured as far as the order has come. */}
                <View style={{ width: 16, alignItems: "center" }}>
                  <View style={{ width: 16, height: 16, borderRadius: 8, marginTop: 2, alignItems: "center", justifyContent: "center", backgroundColor: i <= idx ? th.primary : "#C3C8C4" }}>
                    {i <= idx ? <Icon name="check" size={10} color="#fff" /> : null}
                  </View>
                  {i < steps.length - 1 ? <View style={{ flex: 1, width: 2, marginTop: 2, backgroundColor: i < idx ? th.primary : th.line }} /> : null}
                </View>
                <View style={{ flex: 1, paddingBottom: i === steps.length - 1 ? 0 : 14 }}>
                  <T bold={i <= idx ? 600 : false} muted={i > idx}>{t(`order.steps.${s}`)}</T>
                  {at(s) ? <T muted size={12}>{time(at(s))}</T> : null}
                </View>
              </Row>
            ))}
          </Card>
        ) : null}

        <Card style={[cancelled ? { marginTop: 12 } : null, o.address ? { paddingBottom: 2 } : null]}>
          <T bold size={17} style={{ marginBottom: 6 }}>{o.store.name} · {t("order.number", { n: num(o.number) })}</T>
          {o.items.map((i) => (
            <SumRow key={i.id} label={`${tr(i.name)}${i.options?.length ? ` (${i.options.map((x) => tr(x.name)).join(sep)})` : ""} × ${qtyLabel(i.quantity, i.unit)}`} value={money(i.lineTotal, o.currency)} />
          ))}
          {o.deliveryFee ? <SumRow label={t("cart.delivery")} value={money(o.deliveryFee, o.currency)} /> : null}
          {o.serviceFee ? <SumRow label={t("checkout.serviceFee")} value={money(o.serviceFee, o.currency)} /> : null}
          {o.discount ? <SumRow label={t("checkout.discount")} value={`−${money(o.discount, o.currency)}`} green /> : null}
          {o.tip ? <SumRow label={t("checkout.tip")} value={money(o.tip, o.currency)} /> : null}
          <SumRow total label={t("order.totalCash")} value={money(o.total, o.currency)} />
          {o.address ? <Li icon="map-pin" title={o.address.street} sub={[o.leaveAtDoor ? t("checkout.leaveAtDoor") : "", o.comment].filter(Boolean).join(" · ") || undefined} last /> : null}
        </Card>

        {o.rating ? (
          <Card>
            <Row gap={4} style={{ justifyContent: "center" }}>
              <T>{t("order.yourRating")}:</T>
              {[1, 2, 3, 4, 5].map((i) => <Icon key={i} name="star" weight="fill" size={18} color={o.rating!.food >= i ? th.accent : th.line} />)}
            </Row>
          </Card>
        ) : null}
        <View style={{ padding: 16, gap: 8 }}>
          {o.status === "delivered" && !o.rating ? <Btn icon="star" title={t("order.rate")} onPress={() => setRateOpen(true)} /> : null}
          {o.status === "placed" ? <Btn kind="danger" title={t("order.cancel")} onPress={() => setCancelOpen(true)} /> : null}
          {!active ? <Btn kind="outline" icon="arrows-clockwise" title={t("order.repeat")} loading={repeat.isPending} onPress={() => repeat.mutate(o)} /> : null}
          {repeat.error ? <Hint icon="warning-circle" tone="warn">{errorText(t, (repeat.error as ApiError).code)}</Hint> : null}
        </View>
        {o.status === "cooking" ? <T muted size={13} style={{ textAlign: "center", paddingHorizontal: 30 }}>{t("order.cancelOnlyBefore")}</T> : null}
      </ScrollView>

      <Sheet visible={cancelOpen} onClose={() => setCancelOpen(false)}>
        <View style={{ paddingHorizontal: 18, paddingBottom: 12 }}>
          <T bold size={22}>{t("order.cancelTitle")}</T>
          <T muted style={{ marginVertical: 8, lineHeight: 21 }}>{t("order.cancelText")}</T>
          {(["changed", "long", "mistake", "other"] as const).map((r, i, a) => (
            <Li key={r} title={t(`order.reasons.${r}`)} onPress={() => cancel.mutate(t(`order.reasons.${r}`))} last={i === a.length - 1} />
          ))}
          {cancel.error ? <Hint icon="warning-circle" tone="warn">{errorText(t, (cancel.error as ApiError).code)}</Hint> : null}
        </View>
      </Sheet>
      <RateSheet order={o} visible={rateOpen} onClose={() => setRateOpen(false)} onDone={refresh} />
    </View>
  );
}

const TAGS = ["tasty", "hot", "fast", "polite", "pack"] as const;

function RateSheet({ order, visible, onClose, onDone }: { order: Order; visible: boolean; onClose: () => void; onDone: () => void }) {
  const th = useTheme();
  const { t } = useT();
  const [food, setFood] = useState(0);
  const [courier, setCourier] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [comment, setComment] = useState("");
  const send = useMutation({
    mutationFn: () => api(`/orders/${order.id}/rating`, { body: { food, courier: courier || undefined, tags: tags.map((k) => t(`order.tags.${k}`)), comment } }),
    onSuccess: () => { onClose(); onDone(); },
  });
  const stars = (label: string, v: number, set: (n: number) => void) => (
    <Row gap={4} style={{ justifyContent: "center", marginVertical: 8 }}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Pressable key={i} accessibilityRole="radio" accessibilityLabel={`${label} ${i}/5`} aria-checked={v === i} onPress={() => set(i)} style={{ padding: 4 }}>
          <Icon name="star" weight={v >= i ? "fill" : "regular"} size={40} color={v >= i ? th.accent : "#8B938E"} />
        </Pressable>
      ))}
    </Row>
  );
  return (
    <Sheet visible={visible} onClose={onClose}>
      <ScrollView contentContainerStyle={{ padding: 18, paddingTop: 4 }} {...DRAG_CLOSES_KEYBOARD}>
        <T bold size={22} style={{ textAlign: "center" }}>{t("order.rateTitle")}</T>
        <T muted style={{ textAlign: "center" }}>{order.store.name}</T>
        {stars(t("order.rateTitle"), food, setFood)}
        {order.fulfillment === "delivery" ? (
          <>
            <T bold size={17} style={{ textAlign: "center" }}>{t("order.rateCourier")}</T>
            {stars(t("order.rateCourier"), courier, setCourier)}
          </>
        ) : null}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "center", marginBottom: 14 }}>
          {TAGS.map((k) => <Opt key={k} label={t(`order.tags.${k}`)} on={tags.includes(k)} onPress={() => setTags(tags.includes(k) ? tags.filter((x) => x !== k) : [...tags, k])} />)}
        </View>
        <Field value={comment} onChangeText={setComment} multiline maxLength={500} placeholder={t("order.commentPh")} style={{ marginBottom: 12 }} inputStyle={{ minHeight: 60 }} />
        <Btn title={t("order.send")} disabled={!food} loading={send.isPending} onPress={() => send.mutate()} />
      </ScrollView>
    </Sheet>
  );
}
