import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Platform, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api, ApiError, type Order, type OrderInput, type Promo, type Quote, type StoreDetail } from "../lib/api";
import { distanceKm, etaWindow } from "../lib/geo";
import { errorText, useT } from "../lib/i18n";
import { useCart, useSettings } from "../lib/state";
import { Bar, Btn, Card, Hint, Icon, Li, Loading, Opt, Row, Sheet, SumRow, T, useMoney, useTheme } from "@zarify/app-kit";
import { CURRENCIES, type OrderSlot } from "@zarify/shared";

type Mode = "delivery" | "pickup";

export default function Checkout() {
  const th = useTheme();
  const money = useMoney();
  const { t, tr, start } = useT();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const cart = useCart();
  const address = useSettings((s) => s.address);
  const [mode, setMode] = useState<Mode>("delivery");
  const [when, setWhen] = useState<OrderSlot | null>(null);
  const [leaveAtDoor, setLeaveAtDoor] = useState(false);
  const [replace, setReplace] = useState<OrderInput["replacePolicy"]>("call");
  const [tip, setTip] = useState(0);
  const [changeFrom, setChangeFrom] = useState<number | null>(null);
  const [comment, setComment] = useState("");
  const [promo, setPromo] = useState<string | null>(null);
  const [promoOpen, setPromoOpen] = useState(false);
  const [promoDraft, setPromoDraft] = useState("");
  // One order per visit to this screen, however many times the button is tapped or the request repeated.
  const [key] = useState(() => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`);
  const promos = useQuery({ queryKey: ["orders", "promos", cart.storeId], queryFn: () => api<Promo[]>(`/orders/promos?storeId=${cart.storeId}`), enabled: !!cart.storeId });
  // The hours the venue can take an order for, by its own clock; checked every minute, as time passes.
  const offered = useQuery({ queryKey: ["slots", cart.storeId], queryFn: () => api<OrderSlot[]>(`/stores/${cart.storeId}/slots`), enabled: !!cart.storeId, staleTime: 0, refetchInterval: 60_000 });
  // A chosen hour stays on screen when it is no longer offered: the server says if it is too late for it.
  const slots = [...(when && !offered.data?.some((x) => x.from === when.from) ? [when] : []), ...(offered.data ?? [])];

  const atQ = address ? `?lat=${address.lat}&lng=${address.lng}` : "";
  const store = useQuery({ queryKey: ["store", cart.storeId, atQ], queryFn: () => api<StoreDetail>(`/stores/${cart.storeId}${atQ}`), enabled: !!cart.storeId });
  const input: OrderInput | null =
    cart.storeId && (mode === "pickup" || address)
      ? {
          storeId: cart.storeId,
          items: Object.values(cart.items).map((i) => ({ menuItemId: i.menuItemId, quantity: i.quantity, options: (i.options ?? []).map((o) => o.id) })),
          fulfillment: mode,
          payment: "cash",
          address: mode === "delivery" && address ? { street: address.street, lat: address.lat, lng: address.lng, entrance: address.entrance, floor: address.floor, flat: address.flat, intercom: address.intercom, comment: address.comment } : undefined,
          leaveAtDoor: mode === "delivery" && leaveAtDoor,
          scheduledFor: when?.from,
          replacePolicy: replace,
          comment,
          tip: mode === "delivery" ? tip : 0,
          promoCode: promo ?? undefined,
          changeFrom: changeFrom ?? undefined,
        }
      : null;
  const quote = useQuery({
    queryKey: ["quote", input],
    queryFn: () => api<Quote>("/orders/quote", { body: { ...input, changeFrom: undefined } }),
    enabled: !!input,
    retry: false,
  });
  const place = useMutation({
    mutationFn: () => api<Order>("/orders", { body: { ...input, key } }),
    onSuccess: (o) => {
      cart.clear();
      void qc.invalidateQueries({ queryKey: ["orders"] });
      router.dismissAll();
      router.replace(`/order/${o.id}`);
    },
    // What was fine a minute ago may not be now (a promo code, the prices): the quote says.
    onError: () => void qc.invalidateQueries({ queryKey: ["quote"] }),
  });
  const quoteError = quote.error instanceof ApiError ? quote.error : null;
  const [promoError, setPromoError] = useState<string | null>(null);
  useEffect(() => {
    // An invalid promo would block the quote: drop it and keep the reason on screen.
    if (quoteError?.code.startsWith("promo_")) {
      setPromoError(quoteError.code);
      setPromo(null);
    }
  }, [quoteError?.code]);

  if (!store.data) return <Loading />;
  const s = store.data;
  const cur = s.city.currency;
  const q = quote.data;
  // Cash limits for a new customer or after a missed delivery, and cash closed after several.
  const cashNote = !q?.cash
    ? null
    : q.cash.blocked
      ? { stop: true, text: t("checkout.cashBlocked") }
      : q.cash.limit == null
        ? null
        : q.total > q.cash.limit
          ? { stop: true, text: t("checkout.cashOverLimit", { amount: money(q.cash.limit, cur) }) }
          : { stop: false, text: t(q.cash.reason === "no_show" ? "checkout.cashLimitNoShow" : "checkout.cashLimitNew", { amount: money(q.cash.limit, cur) }) };
  // The quote's distance is by road where the router answers.
  const [etaA] = etaWindow(quote.data?.distanceKm ?? (address ? distanceKm(address, s) : 1.5));
  const isShop = s.partner.type === "shop";

  return (
    <View style={{ flex: 1 }}>
      <Bar title={t("checkout.title")} />
      <ScrollView contentContainerStyle={{ paddingVertical: 6 }} keyboardShouldPersistTaps="handled">
        <Card>
          <Row gap={8}>
            <Opt style={{ flex: 1 }} icon="moped" label={t("checkout.delivery")} on={mode === "delivery"} onPress={() => setMode("delivery")} />
            <Opt style={{ flex: 1 }} icon="person-simple-walk" label={t("checkout.pickup")} on={mode === "pickup"} onPress={() => setMode("pickup")} />
          </Row>
          {mode === "delivery" ? (
            <>
              <Li
                icon="map-pin"
                title={<T bold>{address?.street ?? t("home.chooseAddress")}</T>}
                sub={address ? [address.entrance && `${t("address.entrance")} ${address.entrance}`, address.floor && `${t("address.floor")} ${address.floor}`, address.flat && `${t("address.flat")} ${address.flat}`].filter(Boolean).join(", ") || t("checkout.addressDetails") : undefined}
                onPress={() => router.push("/address")}
              />
              <Li icon="door-open" title={t("checkout.leaveAtDoor")} sub={t("checkout.leaveAtDoorHint")} onPress={() => setLeaveAtDoor(!leaveAtDoor)} last right={<Toggle on={leaveAtDoor} />} />
            </>
          ) : (
            <Li icon="storefront" title={<T bold>{s.name}</T>} sub={`${tr(s.address)} · ${t("checkout.readyIn", { min: 20 })}`} last />
          )}
        </Card>

        <Card>
          <T bold size={17} style={{ marginBottom: 10 }}>{t("checkout.when")}</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            <Opt label={t("checkout.asap", { eta: mode === "pickup" ? "15–25" : `${etaA}–${etaA + 10}` })} on={!when} onPress={() => setWhen(null)} />
            {slots.map((sl) => <Opt key={sl.from} label={sl.label} on={when?.from === sl.from} onPress={() => setWhen(sl)} />)}
          </View>
        </Card>

        {isShop ? (
          <Card>
            <T bold size={17} style={{ marginBottom: 10 }}>{t("checkout.ifMissing")}</T>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {(["call", "replace", "remove"] as const).map((k) => <Opt key={k} label={t(`checkout.${k}`)} on={replace === k} onPress={() => setReplace(k)} />)}
            </View>
          </Card>
        ) : null}

        <Card>
          <T bold size={17} style={{ marginBottom: 4 }}>{t("checkout.payment")}</T>
          <Li icon="money" title={<T bold>{t("checkout.cash")}</T>} sub={mode === "pickup" ? t("checkout.cashPickup") : undefined} right={<Icon name="check" size={20} color={th.primary} />} />
          {/* App Review refuses features announced but not there yet (guideline 2.1), so iPhones show cash only. */}
          {Platform.OS !== "ios" ? <Li icon="credit-card" title={<T muted>{t("checkout.card")}</T>} right={<T muted size={13}>{t("checkout.soon")}</T>} /> : null}
          <T size={14} style={{ marginTop: 10, marginBottom: 8 }}>{t("checkout.changeFrom")}</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            <Opt label={t("checkout.noChange")} on={changeFrom == null} onPress={() => setChangeFrom(null)} />
            {CURRENCIES[cur].bills.filter((b) => !q || b >= q.total).map((b) => <Opt key={b} label={money(b, cur)} on={changeFrom === b} onPress={() => setChangeFrom(b)} />)}
          </View>
          <Li
            icon="gift"
            title={promo ? <T bold>{promo}</T> : t("checkout.promo")}
            sub={promoError ? <T size={13} style={{ color: th.danger }}>{errorText(t, promoError)}</T> : undefined}
            onPress={() => { setPromoDraft(promo ?? ""); setPromoOpen(true); }}
            last
          />
        </Card>

        {mode === "delivery" ? (
          <Card>
            <T bold size={17} style={{ marginBottom: 10 }}>{t("checkout.tip")}</T>
            <Row gap={8}>
              {[0, ...CURRENCIES[cur].tips].map((v) => <Opt key={v} style={{ flex: 1 }} label={v ? money(v, cur) : t("checkout.noTip")} on={tip === v} onPress={() => setTip(v)} />)}
            </Row>
            <T muted size={12} style={{ marginTop: 8 }}>{t("checkout.tipHint")}</T>
          </Card>
        ) : null}

        <Card>
          <View style={{ backgroundColor: th.background, borderRadius: 14, paddingVertical: 8, paddingHorizontal: 14 }}>
            <T muted size={12}>{t("checkout.comment")}</T>
            <TextInput value={comment} onChangeText={setComment} placeholder={t("checkout.commentPh")} placeholderTextColor={th.muted} multiline maxLength={500} style={{ minHeight: 44, fontSize: 16, color: th.text, textAlign: start }} />
          </View>
        </Card>

        <Card>
          {q ? (
            <>
              <SumRow label={t("cart.items")} value={money(q.subtotal, cur)} />
              {mode === "delivery" ? (
                <>
                  <SumRow label={t("cart.delivery")} value={q.deliveryFee ? money(q.deliveryFee, cur) : t("common.free")} green={!q.deliveryFee} />
                  <SumRow label={t("checkout.serviceFee")} value={money(q.serviceFee, cur)} />
                </>
              ) : null}
              {q.discount ? <SumRow label={`${t("checkout.discount")} ${promo ?? ""}`} value={`−${money(q.discount, cur)}`} green /> : null}
              {q.tip ? <SumRow label={t("checkout.tip")} value={money(q.tip, cur)} /> : null}
              <SumRow total label={t("checkout.total")} value={money(q.total, cur)} />
            </>
          ) : quote.isFetching ? (
            <Loading />
          ) : (
            <T muted>{errorText(t, quoteError?.code ?? (input ? undefined : "address_required"))}</T>
          )}
        </Card>
        {cashNote ? <Hint icon={cashNote.stop ? "warning" : "info"} tone={cashNote.stop ? "warn" : undefined} style={{ marginHorizontal: 16 }}>{cashNote.text}</Hint> : null}
        {place.error ? <Hint icon="warning" tone="warn" style={{ marginHorizontal: 16 }}>{errorText(t, (place.error as ApiError).code)}</Hint> : null}
      </ScrollView>
      <View style={{ padding: 16, paddingBottom: insets.bottom + 12, backgroundColor: th.card, borderTopWidth: 1, borderTopColor: th.line }}>
        <Btn
          title={t("checkout.place")}
          right={q ? `${money(q.total, cur)} · ${t("checkout.byCash")}` : undefined}
          disabled={!q || q.belowMinimumBy > 0 || !!cashNote?.stop}
          loading={place.isPending}
          onPress={() => (mode === "delivery" && !address ? router.push("/address") : place.mutate())}
        />
      </View>

      <Sheet visible={promoOpen} onClose={() => setPromoOpen(false)}>
        <View style={{ padding: 18, gap: 12 }}>
          <T bold size={22}>{t("checkout.promo")}</T>
          <TextInput
            value={promoDraft}
            onChangeText={(v) => setPromoDraft(v.toUpperCase())}
            autoCapitalize="characters"
            placeholder={t("checkout.promoEnter")}
            placeholderTextColor={th.muted}
            style={{ backgroundColor: th.background, borderRadius: 14, padding: 14, fontSize: 18, color: th.text }}
          />
          <Btn title={t("checkout.apply")} onPress={() => { setPromoError(null); setPromo(promoDraft.trim() || null); setPromoOpen(false); }} />
          {promos.data?.length ? (
            <Row gap={8} style={{ flexWrap: "wrap" }}>
              {promos.data.map((p) => <Opt key={p.code} label={p.code} onPress={() => setPromoDraft(p.code)} />)}
            </Row>
          ) : null}
        </View>
      </Sheet>
    </View>
  );
}

function Toggle({ on }: { on: boolean }) {
  const th = useTheme();
  return (
    <View style={{ width: 51, height: 31, borderRadius: 16, backgroundColor: on ? th.primary : "#d5d8d5", padding: 2, alignItems: on ? "flex-end" : "flex-start" }}>
      <View style={{ width: 27, height: 27, borderRadius: 14, backgroundColor: "#fff" }} />
    </View>
  );
}
