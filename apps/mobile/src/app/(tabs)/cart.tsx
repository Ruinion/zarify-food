import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { deliveryFee } from "@zarify/shared";
import { api, type StoreDetail } from "../../lib/api";
import { distanceKm } from "../../lib/geo";
import { useT } from "../../lib/i18n";
import { cartSubtotal, lineKey, useAuth, useCart, useSettings } from "../../lib/state";
import { Bar, Btn, Card, Chip, Empty, Hint, Loading, Photo, Row, Stepper, SumRow, T, useMoney, useTheme } from "@zarify/app-kit";
import { useQtyLabel } from "../../ui/parts";

export default function CartScreen() {
  const th = useTheme();
  const money = useMoney();
  const { t, tr } = useT();
  const qtyLabel = useQtyLabel();
  const insets = useSafeAreaInsets();
  const cart = useCart();
  const address = useSettings((s) => s.address);
  const signedIn = !!useAuth((s) => s.token);
  const atQ = address ? `?lat=${address.lat}&lng=${address.lng}` : "";
  const store = useQuery({
    queryKey: ["store", cart.storeId, atQ],
    queryFn: () => api<StoreDetail>(`/stores/${cart.storeId}${atQ}`),
    enabled: !!cart.storeId,
  });
  const lines = Object.values(cart.items);

  if (!cart.storeId || !lines.length) {
    return (
      <View style={{ flex: 1 }}>
        <Bar title={t("cart.title")} back={false} />
        <Empty icon="shopping-cart" title={t("cart.empty")} text={t("cart.emptyHint")} action={<Btn title={t("cart.choose")} onPress={() => router.navigate("/")} />} />
      </View>
    );
  }
  if (!store.data) return <Loading />;

  const s = store.data;
  const cur = s.city.currency;
  const sub = cartSubtotal(cart.items);
  const tariff = s.city.tariff;
  const fee = s.freeDelivery ? 0 : deliveryFee(sub, distanceKm(address ?? s.city, s), false, tariff);
  const lack = s.minOrder - sub;
  const storeRef = { id: s.id, name: s.name };

  return (
    <View style={{ flex: 1 }}>
      <Bar title={t("cart.title")} back={router.canGoBack()} />
      <ScrollView contentContainerStyle={{ paddingVertical: 6 }}>
        <Card>
          <Row style={{ justifyContent: "space-between" }}>
            <T bold size={17}>{s.name}</T>
            <Btn kind="secondary" title={t("cart.clear")} onPress={cart.clear} style={{ paddingVertical: 6, paddingHorizontal: 10 }} />
          </Row>
          {lines.map((l) => (
            <Row key={lineKey(l)} style={{ paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: th.line }}>
              <Photo uri={l.imageUrl} emoji={l.emoji} style={{ width: 64, height: 64, borderRadius: 14 }} />
              <View style={{ flex: 1 }}>
                <T size={14} numberOfLines={2}>{tr(l.name)}</T>
                {l.options?.length ? <T muted size={13}>{l.options.map((o) => tr(o.name)).join(", ")}</T> : null}
                <T muted size={13}>{tr(l.weightLabel)}</T>
                <T bold>{money(Math.round(l.price * l.quantity), cur)}</T>
              </View>
              <View style={{ width: 110 }}>
                <Stepper light qty={l.quantity} label={qtyLabel(l.quantity, l.unit)} onInc={() => cart.add(storeRef, l)} onDec={() => cart.dec(lineKey(l))} />
              </View>
            </Row>
          ))}
          <View style={{ flexDirection: "row", marginTop: 12 }}>
            <Chip label={t("cart.addMore")} onPress={() => router.push(`/store/${s.slug}`)} />
          </View>
        </Card>
        {fee > 0 && tariff.freeDeliveryFrom > 0 ? <Hint icon="moped" style={{ marginHorizontal: 16 }}>{t("cart.freeHint", { amount: money(tariff.freeDeliveryFrom - sub, cur) })}</Hint> : null}
        <Card>
          <SumRow label={t("cart.items")} value={money(sub, cur)} />
          <SumRow label={t("cart.delivery")} value={fee ? money(fee, cur) : t("common.free")} green={!fee} />
        </Card>
      </ScrollView>
      <View style={{ padding: 16, paddingBottom: 12 + (router.canGoBack() ? insets.bottom : 0), backgroundColor: th.card, borderTopWidth: 1, borderTopColor: th.line, gap: 8 }}>
        {lack > 0 ? <T muted size={13} style={{ textAlign: "center" }}>{t("cart.minHint", { min: money(s.minOrder, cur), missing: money(lack, cur) })}</T> : null}
        <Btn
          title={t("cart.next")}
          right={money(sub + fee, cur)}
          disabled={lack > 0}
          onPress={() => router.push(signedIn ? "/checkout" : { pathname: "/login", params: { next: "/checkout" } })}
        />
      </View>
    </View>
  );
}
