import { formatDate, pollMs, VENUE_REASONS } from "@zarify/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiError, Btn, Card, Empty, Hint, Icon, type IconName, IconText, Li, LoadError, Loading, Row, Sheet, T, Toggle, useMoney, useNum, useTheme } from "@zarify/app-kit";
import { useState } from "react";
import { FlatList, Linking, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { callThroughZarify, WEB_URL } from "../../../lib/api";
import { errorText, useT } from "../../../lib/i18n";
import { call } from "../../../lib/links";
import { Hero } from "../../../ui/hero";
import { type OrderTab, type PartnerOrder, type PartnerStore, type StoreCourier, usePartnerStores, usePartnerSummary } from "../../../lib/partner";

const TABS: Exclude<OrderTab, "scheduled">[] = ["new", "work", "ready", "done"];

export default function PartnerOrders() {
  const th = useTheme();
  const num = useNum();
  const { t, start } = useT();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const stores = usePartnerStores();
  const { store, isLoading } = stores;
  const summary = usePartnerSummary(store?.id);
  const [tab, setTab] = useState<OrderTab>("new");
  const orders = useQuery({
    queryKey: ["partner", "orders", store?.id, tab],
    queryFn: () => api<PartnerOrder[]>(`/partner/stores/${store!.id}/orders?tab=${tab}`),
    enabled: !!store,
    refetchInterval: tab === "done" ? false : () => pollMs(5000),
  });
  const setOpen = useMutation({
    mutationFn: (isOpen: boolean) => api(`/partner/stores/${store!.id}/open`, { body: { isOpen } }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["partner"] }),
  });

  if (isLoading) return <Loading />;
  if (stores.isError && !stores.data) return <View style={{ flex: 1, paddingTop: insets.top }}><LoadError busy={stores.isFetching} onRetry={() => void stores.refetch()} /></View>;
  if (!store) return <View style={{ flex: 1, paddingTop: insets.top }}><Empty icon="storefront" title={t("partner.stores.none")} text={t("partner.stores.noneHint")} /></View>;

  if (store.verification !== "approved") return <NotVerified store={store} />;
  const isOpen = summary.data?.isOpen ?? store.isOpen;
  const counts = summary.data?.counts;
  const label = (k: OrderTab) => (k === "work" && store.type === "shop" ? t("partner.orders.tabs.workShop") : t(`partner.orders.tabs.${k}`));

  return (
    <FlatList
      data={orders.data ?? []}
      keyExtractor={(o) => o.id}
      refreshing={orders.isRefetching}
      onRefresh={() => void qc.invalidateQueries({ queryKey: ["partner"] })}
      contentContainerStyle={{ paddingBottom: 30 }}
      ListHeaderComponent={
        <>
          <Hero compact>
            <Row style={{ justifyContent: "space-between" }}>
              <Text numberOfLines={2} style={{ flex: 1, color: "#fff", fontSize: 22, fontWeight: "800", textAlign: start }}>{store.name}</Text>
              <Pressable
                accessibilityRole="switch"
                aria-checked={isOpen}
                disabled={setOpen.isPending}
                onPress={() => setOpen.mutate(!isOpen)}
                style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44, opacity: setOpen.isPending ? 0.6 : 1 }}
              >
                <Toggle onDark on={isOpen} />
                <Text style={{ color: "#fff", fontWeight: "700" }}>{isOpen ? t("partner.orders.open") : t("partner.orders.closed")}</Text>
              </Pressable>
            </Row>
            <Row gap={6} style={{ marginTop: 14, alignItems: "stretch" }}>
              {TABS.map((k) => {
                const on = tab === k;
                const n = k === "done" ? 0 : (counts?.[k] ?? 0);
                return (
                  <Pressable key={k} accessibilityRole="tab" aria-selected={on} onPress={() => setTab(k)} style={{ flexGrow: 1, flexShrink: 1, alignItems: "center", justifyContent: "center", minHeight: 54, paddingVertical: 8, paddingHorizontal: 4, borderRadius: 12, backgroundColor: on ? "#fff" : "rgba(255,255,255,.14)" }}>
                    <Text numberOfLines={1} style={{ color: on ? th.primaryDark : "#fff", fontWeight: "700", fontSize: 12.5 }}>{label(k)}</Text>
                    {k !== "done" ? <Text style={{ color: on ? th.primary : "rgba(255,255,255,.92)", fontWeight: "800", fontSize: 15 }}>{num(n)}</Text> : null}
                  </Pressable>
                );
              })}
            </Row>
          </Hero>
          {setOpen.error ? <Hint icon="warning-circle" tone="warn" style={{ margin: 16, marginBottom: 0 }}>{errorText(t, (setOpen.error as ApiError).code)}</Hint> : null}
          {summary.data?.documentsDue.length ? (
            <Hint icon="warning" tone="warn" style={{ margin: 16, marginBottom: 0 }}>
              {t(summary.data.documentsDue.some((d) => d.expired) ? "partner.orders.docsExpired" : "partner.orders.docsSoon", { n: num(summary.data.documentsDue.length) })}
            </Hint>
          ) : null}
          {!isOpen ? <Hint icon="lock" tone="warn" style={{ margin: 16, marginBottom: 0 }}>{t("partner.orders.closedHint")}</Hint> : null}
          {tab === "scheduled" ? (
            <View style={{ margin: 16, marginBottom: 0, gap: 10 }}>
              <Btn kind="secondary" size="sm" title={t("partner.orders.back")} onPress={() => setTab("new")} />
              <Hint icon="alarm">{t("partner.orders.preordersHint")}</Hint>
            </View>
          ) : counts?.scheduled ? (
            <Btn kind="outline" style={{ margin: 16, marginBottom: 0 }} icon="alarm" title={t("partner.orders.preorders", { n: num(counts.scheduled) })} onPress={() => setTab("scheduled")} />
          ) : null}
          {orders.isLoading ? <Loading /> : null}
          {orders.isError && !orders.data ? <LoadError title={t("errors.network")} busy={orders.isFetching} onRetry={() => void orders.refetch()} /> : null}
          {orders.data?.length === 0 ? <Empty icon={tab === "new" ? "bell" : "tray"} title={t("partner.orders.empty")} /> : null}
        </>
      }
      renderItem={({ item }) => <OrderCard o={item} store={store} />}
    />
  );
}

function OrderCard({ o, store }: { o: PartnerOrder; store: PartnerStore }) {
  const th = useTheme();
  const money = useMoney();
  const num = useNum();
  const { t, tr, sep, rtl, locale } = useT();
  const qc = useQueryClient();
  const [sheet, setSheet] = useState<"reject" | "cancel" | "assign" | "noShow" | null>(null);
  const act = useMutation({
    mutationFn: ({ path, body }: { path: string; body?: object }) => api(`/partner/orders/${o.id}/${path}`, { body: body ?? {} }),
    onSuccess: () => {
      setSheet(null);
      void qc.invalidateQueries({ queryKey: ["partner"] });
    },
  });
  const callCustomer = useMutation({ mutationFn: () => callThroughZarify(o.id) });
  const couriers = useQuery({
    queryKey: ["partner", "couriers", store.id],
    queryFn: () => api<StoreCourier[]>(`/partner/stores/${store.id}/couriers`),
    enabled: sheet === "assign",
  });

  const time = (iso: string) => formatDate(iso, locale, { date: false });
  const ago = Math.max(0, Math.round((Date.now() - new Date(o.createdAt).getTime()) / 60_000));
  const own = o.fulfillment === "delivery" && o.deliveryMode === "own";
  const pickup = o.fulfillment === "pickup";
  const busy = (path: string) => act.isPending && act.variables?.path === path;
  const courierName = o.courier?.user.name || o.courier?.user.phone || "";
  const fresh = o.status === "placed";

  return (
    <Card style={{ marginTop: 12, borderWidth: fresh ? 2 : 0, borderColor: th.accent }}>
      <Row style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
        <View style={{ flex: 1 }}>
          <T bold size={20}>{t("order.number", { n: num(o.number) })}</T>
          <T muted size={13}>{time(o.createdAt)} · {t("partner.common.minAgo", { n: num(ago) })}</T>
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <T bold size={18}>{money(o.subtotal, o.currency)}</T>
          <IconText icon={o.payment === "cash" ? "money" : "credit-card"} muted size={13}>{o.payment === "cash" ? t("partner.orders.cash") : t("partner.orders.card")}</IconText>
        </View>
      </Row>
      <Row gap={6} style={{ marginTop: 8, flexWrap: "wrap" }}>
        <Tag icon={pickup ? "person-simple-walk" : "moped"} text={pickup ? t("partner.orders.pickup") : own ? t("partner.orders.ownDelivery") : t("partner.orders.delivery")} />
        {o.scheduledFor ? <Tag icon="alarm" text={t("partner.orders.scheduled", { time: time(o.scheduledFor) })} strong /> : null}
        {o.releaseAt ? <Tag icon="clock-countdown" text={t("partner.orders.releaseAt", { time: time(o.releaseAt) })} /> : null}
        {o.status in STATUS_TAGS ? <Tag text={t(`partner.orders.statuses.${o.status}`)} /> : null}
      </Row>
      <View style={{ marginTop: 10, gap: 6 }}>
        {o.items.map((i) => (
          <Row key={i.id} style={{ alignItems: "flex-start" }}>
            <View style={{ flex: 1 }}>
              <T>{tr(i.name)}</T>
              {i.options?.length ? <T muted size={13}>{i.options.map((x) => tr(x.name)).join(sep)}</T> : null}
            </View>
            <T bold style={{ flexShrink: 0, textAlign: rtl ? "left" : "right" }}>{i.unit === "kg" ? `${num(i.quantity, 1)} ${t("common.kg")}` : `× ${num(i.quantity)}`}</T>
          </Row>
        ))}
      </View>
      {o.comment ? <IconText icon="chat-circle-dots" style={{ marginTop: 8 }}>{o.comment}</IconText> : null}
      {o.cancelReason || o.cancelCode === "unanswered" ? <T muted style={{ marginTop: 8 }}>— {o.cancelReason || t("order.why.unanswered")}</T> : null}
      {o.canCall || (pickup && o.customer.phone && o.status !== "delivered") ? (
        <Row gap={12} style={{ marginTop: 10, alignItems: "center" }}>
          <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: th.tint, alignItems: "center", justifyContent: "center" }}>
            <Icon name="user" size={20} color={th.primary} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <T>{o.customer.name || o.customer.phone || t("partner.orders.customer")}</T>
            {o.customer.phone ? <T muted size={13} style={{ marginTop: 2 }}>{o.customer.phone}</T> : null}
          </View>
          {o.canCall ? (
            // Shaeen Adolt's number rings the venue, then connects it: neither side sees the other's number.
            <Btn kind="secondary" icon="phone" label={t("courier.common.call")} loading={callCustomer.isPending} onPress={() => callCustomer.mutate()} />
          ) : (
            <Btn kind="secondary" icon="phone" label={t("courier.common.call")} onPress={() => call(o.customer.phone!)} />
          )}
        </Row>
      ) : null}
      {callCustomer.isSuccess ? <Hint icon="phone" style={{ marginTop: 8 }}>{t("courier.order.calling")}</Hint> : null}
      {callCustomer.error ? <Hint icon="warning-circle" tone="warn" style={{ marginTop: 8 }}>{errorText(t, (callCustomer.error as ApiError).code)}</Hint> : null}
      {o.fulfillment === "delivery" && (o.status === "cooking" || o.status === "ready") ? (
        <View style={{ marginTop: 10, padding: 10, borderRadius: 12, backgroundColor: th.control }}>
          <IconText icon="moped" size={14}>
            {!o.courier ? t("partner.orders.courierWaiting") : o.courierArrivedAt ? t("partner.orders.courierArrived", { name: courierName }) : t("partner.orders.courierOnWay", { name: courierName })}
          </IconText>
        </View>
      ) : null}

      {act.error ? <Hint icon="warning-circle" tone="warn" style={{ marginTop: 10 }}>{errorText(t, (act.error as ApiError).code)}</Hint> : null}

      {o.status === "placed" ? (
        <Row gap={8} style={{ marginTop: 12 }}>
          <Btn kind="danger" title={t("partner.orders.reject")} style={{ flex: 1 }} onPress={() => setSheet("reject")} />
          <Btn title={t("partner.orders.accept")} style={{ flex: 2 }} loading={busy("accept")} onPress={() => act.mutate({ path: "accept" })} />
        </Row>
      ) : null}
      {o.status === "cooking" ? (
        <View style={{ marginTop: 12, gap: 8 }}>
          {own ? <Btn kind="secondary" icon={o.courier ? "arrows-clockwise" : "moped"} title={o.courier ? t("partner.orders.reassign", { name: courierName }) : t("partner.orders.assign")} onPress={() => setSheet("assign")} /> : null}
          <Btn
            title={pickup ? t("partner.orders.readyPickup") : own ? t("partner.orders.readyOwn") : t("partner.orders.ready")}
            loading={busy("ready")}
            onPress={() => act.mutate({ path: "ready" })}
          />
          <Btn size="sm" kind="danger" title={t("partner.orders.cancel")} onPress={() => setSheet("cancel")} />
        </View>
      ) : null}
      {o.status === "ready" && pickup ? (
        <View style={{ marginTop: 12, gap: 8 }}>
          <Btn icon="check-circle" title={t("partner.orders.handover")} loading={busy("handover")} onPress={() => act.mutate({ path: "handover" })} />
          <Btn size="sm" kind="danger" title={t("partner.orders.noShow")} onPress={() => setSheet("noShow")} />
        </View>
      ) : null}
      {o.status === "ready" && own && !o.courier ? <Btn kind="secondary" icon="moped" title={t("partner.orders.assign")} style={{ marginTop: 12 }} onPress={() => setSheet("assign")} /> : null}

      <Sheet visible={sheet === "noShow"} onClose={() => setSheet(null)}>
        <View style={{ paddingHorizontal: 18, paddingBottom: 12, gap: 12 }}>
          <T bold size={22}>{t("partner.orders.noShowTitle", { n: num(o.number) })}</T>
          <T muted style={{ lineHeight: 21 }}>{t("partner.orders.noShowText")}</T>
          <Btn kind="danger" title={t("partner.orders.noShowConfirm")} loading={busy("no-show")} onPress={() => act.mutate({ path: "no-show", body: { reason: t("partner.orders.noShowReason") } })} />
        </View>
      </Sheet>

      <Sheet visible={sheet === "reject" || sheet === "cancel"} onClose={() => setSheet(null)}>
        <View style={{ paddingHorizontal: 18, paddingBottom: 12 }}>
          <T bold size={22} style={{ marginBottom: 6 }}>{sheet === "cancel" ? t("partner.orders.cancelTitle") : t("partner.orders.rejectTitle")}</T>
          {VENUE_REASONS.map((r, i) => (
            <Li key={r} title={t(`partner.orders.reasons.${r}`)} last={i === VENUE_REASONS.length - 1} onPress={() => act.mutate({ path: sheet === "cancel" ? "cancel" : "reject", body: { reason: t(`partner.orders.reasons.${r}`), code: r } })} />
          ))}
        </View>
      </Sheet>
      <Sheet visible={sheet === "assign"} onClose={() => setSheet(null)}>
        <View style={{ paddingHorizontal: 18, paddingBottom: 12 }}>
          <T bold size={22} style={{ marginBottom: 6 }}>{t("partner.orders.assignTitle")}</T>
          {couriers.isLoading ? <Loading /> : null}
          {couriers.data?.length === 0 ? <T muted>{t("partner.orders.noCouriers")}</T> : null}
          {couriers.data?.map((c, i, all) => (
            <Li
              key={c.userId}
              icon="moped"
              iconColor={c.online ? th.success : th.muted}
              title={c.user.name || c.user.phone}
              sub={`${c.online ? t("partner.orders.online") : t("partner.orders.offline")} · ${t("partner.orders.cashOnHand", { amount: money(c.openCash, o.currency) })}`}
              last={i === all.length - 1}
              onPress={() => act.mutate({ path: "assign", body: { courierId: c.userId } })}
            />
          ))}
          {act.error && sheet === "assign" ? <Hint icon="warning-circle" tone="warn">{errorText(t, (act.error as ApiError).code)}</Hint> : null}
        </View>
      </Sheet>
    </Card>
  );
}

/** Final statuses shown as a tag in the history tab. */
const STATUS_TAGS = { picked_up: 1, delivered: 1, failed_delivery: 1, rejected: 1, cancelled: 1 };

function Tag({ text, icon, strong }: { text: string; icon?: IconName; strong?: boolean }) {
  const th = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: strong ? th.newOrderBg : th.control, borderRadius: 10, paddingVertical: 4, paddingHorizontal: 9 }}>
      {icon ? <Icon name={icon} size={14} color={strong ? th.newOrderText : th.muted} /> : null}
      <T size={13} style={strong ? { color: th.newOrderText, fontWeight: "700" } : undefined}>{text}</T>
    </View>
  );
}

/** A venue still being checked: its application is filled in on the partner web; orders come once it is approved. */
function NotVerified({ store }: { store: PartnerStore }) {
  const { t } = useT();
  const insets = useSafeAreaInsets();
  const v = store.verification as Exclude<PartnerStore["verification"], "approved">;
  return (
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <Empty
        icon={v === "rejected" ? "prohibit" : "seal-check"}
        title={t(`partner.venue.state.${v}`)}
        text={t(`partner.venue.hint.${v}`)}
        action={<Btn kind="secondary" icon="globe" title={t("partner.venue.open")} onPress={() => void Linking.openURL(`${WEB_URL}/partner/application`)} />}
      />
    </View>
  );
}
