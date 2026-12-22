import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { deliveryFee } from "@zarify/shared";
import { api, type Quote, type StoreDetail } from "../../lib/api";
import { distanceKm } from "../../lib/geo";
import { useT } from "../../lib/i18n";
import { cartSubtotal, lineKey, useAuth, useCart, useSettings } from "../../lib/state";
import { Bar, Btn, Card, Chip, Empty, Hint, LoadError, Loading, Photo, Row, Stepper, SumRow, T, useMoney, useTheme } from "@zarify/app-kit";
import { ConfirmSheet } from "../../ui/confirm";
import { useQtyLabel } from "../../ui/parts";

export default function CartScreen() {
  const th = useTheme();
  const money = useMoney();
  const { t, tr, sep } = useT();
  const qtyLabel = useQtyLabel();
  const insets = useSafeAreaInsets();
  const cart = useCart();
  const address = useSettings((s) => s.address);
  const signedIn = !!useAuth((s) => s.token);
  const [clearing, setClearing] = useState(false);
  const atQ = address ? `?lat=${address.lat}&lng=${address.lng}` : "";
  const store = useQuery({
    queryKey: ["store", cart.storeId, atQ],
    queryFn: () => api<StoreDetail>(`/stores/${cart.storeId}${atQ}`),
    enabled: !!cart.storeId,
  });
  const lines = Object.values(cart.items);
  // The price the checkout will show: by the server, once it is known who orders and where to.
  const input = {
    storeId: cart.storeId,
    items: lines.map((i) => ({ menuItemId: i.menuItemId, quantity: i.quantity, options: (i.options ?? []).map((o) => o.id) })),
    address: address && { street: address.street, lat: address.lat, lng: address.lng },
  };
  const quote = useQuery({
    queryKey: ["quote", input],
    queryFn: () => api<Quote>("/orders/quote", { body: input }),
    enabled: signedIn && !!address && !!cart.storeId && !!lines.length,
    retry: false,
    placeholderData: keepPreviousData,
  });

  if (!cart.storeId || !lines.length) {
    return (
      <View style={{ flex: 1 }}>
        <Bar title={t("cart.title")} back={false} />
        <Empty icon="shopping-cart" title={t("cart.empty")} text={t("cart.emptyHint")} action={<Btn title={t("cart.choose")} onPress={() => router.navigate("/")} />} />
      </View>
    );
  }
  if (!store.data) {
    return (
      <View style={{ flex: 1 }}>
        <Bar title={t("cart.title")} back={router.canGoBack()} />
        {store.isError ? <LoadError busy={store.isFetching} onRetry={() => void store.refetch()} /> : <Loading />}
      </View>
    );
  }

  const s = store.data;
  const cur = s.city.currency;
  // While a change is being priced: this cart, over the distance of the last answer.
  const q = quote.isPlaceholderData ? undefined : quote.data;
  const sub = q?.subtotal ?? cartSubtotal(cart.items);
  const tariff = s.city.tariff;
  const fee = q?.deliveryFee ?? (s.freeDelivery ? 0 : deliveryFee(sub, quote.data?.distanceKm ?? distanceKm(address ?? s.city, s), false, tariff));
  const service = q?.serviceFee ?? tariff.serviceFee;
  const total = q?.total ?? sub + fee + service;
  const lack = s.minOrder - sub;
  const storeRef = { id: s.id, name: s.name };

  return (
    <View style={{ flex: 1 }}>
      <Bar title={t("cart.title")} back={router.canGoBack()} />
      <ScrollView contentContainerStyle={{ paddingVertical: 6 }}>
        <Card>
          <Row>
            <T bold size={17} style={{ flex: 1 }}>{s.name}</T>
            <Btn size="sm" kind="secondary" icon="trash" title={t("cart.clear")} onPress={() => setClearing(true)} />
          </Row>
          {lines.map((l) => (
            <Row key={lineKey(l)} style={{ alignItems: "flex-start", paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: th.line }}>
              <Photo uri={l.imageUrl} emoji={l.emoji} style={{ width: 64, height: 64, borderRadius: 14 }} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <T>{tr(l.name)}</T>
                {l.options?.length ? <T muted size={13} style={{ marginTop: 2 }}>{l.options.map((o) => tr(o.name)).join(sep)}</T> : null}
                <T muted size={13} style={{ marginTop: 2 }}>{tr(l.weightLabel)}</T>
                <Row style={{ marginTop: 8, justifyContent: "space-between" }}>
                  <T bold size={16}>{money(Math.round(l.price * l.quantity), cur)}</T>
                  <View style={{ minWidth: 116 }}>
                    <Stepper light qty={l.quantity} label={qtyLabel(l.quantity, l.unit)} onInc={() => cart.add(storeRef, l)} onDec={() => cart.dec(lineKey(l))} />
                  </View>
                </Row>
              </View>
            </Row>
          ))}
          <View style={{ flexDirection: "row", marginTop: 12 }}>
            <Chip label={t("cart.addMore")} onPress={() => router.push(`/store/${s.slug}`)} />
          </View>
        </Card>
        {fee > 0 && tariff.freeDeliveryFrom > 0 ? <Hint icon="moped" style={{ marginHorizontal: 16, marginVertical: 6 }}>{t("cart.freeHint", { amount: money(tariff.freeDeliveryFrom - sub, cur) })}</Hint> : null}
        <Card>
          <SumRow label={t("cart.items")} value={money(sub, cur)} />
          <SumRow label={t("cart.delivery")} value={fee ? money(fee, cur) : t("common.free")} green={!fee} />
          {service ? <SumRow label={t("checkout.serviceFee")} value={money(service, cur)} /> : null}
          <SumRow total label={t("checkout.total")} value={money(total, cur)} />
        </Card>
      </ScrollView>
      <View style={{ padding: 16, paddingBottom: 12 + (router.canGoBack() ? insets.bottom : 0), backgroundColor: th.card, borderTopWidth: 1, borderTopColor: th.line, gap: 8 }}>
        {lack > 0 ? <Hint icon="info" tone="warn">{t("cart.minHint", { min: money(s.minOrder, cur), missing: money(lack, cur) })}</Hint> : null}
        <Btn
          title={t("cart.next")}
          right={money(total, cur)}
          disabled={lack > 0}
          onPress={() => router.push(signedIn ? "/checkout" : { pathname: "/login", params: { next: "/checkout" } })}
        />
      </View>
      <ConfirmSheet
        visible={clearing} title={t("cart.clearTitle")} text={t("cart.clearText")} confirm={t("cart.clear")} danger
        onConfirm={() => { setClearing(false); cart.clear(); }} onClose={() => setClearing(false)}
      />
    </View>
  );
}
