import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, type ScrollViewInstance, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { deliveryFee } from "@zarify/shared";
import { api, type ApiError, type MenuItem, type StoreDetail } from "../../lib/api";
import { useT } from "../../lib/i18n";
import { Bar, Hint, Icon, IconBtn, type IconName, LoadError, Loading, Photo, Row, Stepper, T, useMoney, useNum, useTheme } from "@zarify/app-kit";
import { distanceKm, etaWindow } from "../../lib/geo";
import { useSettings } from "../../lib/state";
import { CartBar, hasOptions, HeartBtn, ItemSheet, Price, SwapSheet, useEta, useCartControls, useQtyLabel } from "../../ui/parts";

export default function StoreScreen() {
  // `item`: a dish to open at once, e.g. from favourites.
  const { id, item } = useLocalSearchParams<{ id: string; item?: string }>();
  const at = useSettings((s) => s.address);
  // With the delivery address, the venue comes with that address's zone tariff.
  const atQ = at ? `?lat=${at.lat}&lng=${at.lng}` : "";
  const q = useQuery({ queryKey: ["store", id, atQ], queryFn: () => api<StoreDetail>(`/stores/${id}${atQ}`) });
  const { t } = useT();
  if (!q.data) {
    const missing = (q.error as ApiError | null)?.code === "store_not_found";
    return (
      <View style={{ flex: 1 }}>
        <Bar />
        {q.isLoading ? <Loading /> : <LoadError title={missing ? t("errors.store_not_found") : undefined} busy={q.isFetching} onRetry={missing ? undefined : () => void q.refetch()} />}
      </View>
    );
  }
  return <Menu store={q.data} itemId={item} />;
}

/** The category tabs with their line. */
const TABS_HEIGHT = 56;

function Menu({ store, itemId }: { store: StoreDetail; itemId?: string }) {
  const th = useTheme();
  const money = useMoney();
  const num = useNum();
  const eta = useEta();
  const { t, tr, rtl } = useT();
  const qtyLabel = useQtyLabel();
  const insets = useSafeAreaInsets();
  const ctl = useCartControls({ id: store.id, name: store.name });
  const [open, setOpen] = useState<MenuItem | null>(() => (itemId && store.categories.flatMap((c) => c.items).find((i) => i.id === itemId)) || null);
  const [activeCat, setActiveCat] = useState(0);
  const scroll = useRef<ScrollViewInstance>(null);
  const offsets = useRef<number[]>([]);
  // Once the category tabs reach the phone's status bar, a copy of them stays under it, with the way back beside it.
  const tabsY = useRef(Infinity);
  const [stuck, setStuck] = useState(false);
  const strip = useRef<ScrollViewInstance>(null);
  const tabX = useRef<number[]>([]);
  // Two dishes in a row on any phone (the app is at most 480 wide).
  const dishWidth = Math.floor((Math.min(useWindowDimensions().width, 480) - 16 * 2 - 10) / 2);
  const cur = store.city.currency;
  const cats = store.categories.filter((c) => c.items.length);
  const address = useSettings((s) => s.address);
  const km = distanceKm(address ?? store.city, store);
  const [etaFrom, etaTo] = etaWindow(km);
  const back = () => (router.canGoBack() ? router.back() : router.replace("/"));
  // The current category's tab stays in sight. (Right to left, iPhones and Android count x from different ends.)
  useEffect(() => {
    if (stuck && !rtl) strip.current?.scrollTo({ x: Math.max(0, (tabX.current[activeCat] ?? 0) - 16), animated: true });
  }, [activeCat, stuck, rtl]);
  const tabs = (pinned: boolean) => (
    <ScrollView ref={pinned ? strip : undefined} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingHorizontal: pinned ? 4 : 16, paddingVertical: 8 }}>
      {cats.map((c, i) => (
        <Pressable
          key={c.id}
          accessibilityRole="tab"
          aria-selected={i === activeCat}
          onLayout={pinned ? (e) => { tabX.current[i] = e.nativeEvent.layout.x; } : undefined}
          onPress={() => scroll.current?.scrollTo({ y: (offsets.current[i] ?? 0) - insets.top - TABS_HEIGHT, animated: true })}
          style={{ minHeight: 40, justifyContent: "center", paddingHorizontal: 13, borderRadius: 11, backgroundColor: i === activeCat ? th.text : "transparent" }}
        >
          <Text style={{ fontWeight: "600", fontSize: 14, color: i === activeCat ? "#fff" : th.muted }}>{tr(c.name)}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        ref={scroll}
        scrollEventThrottle={16}
        onScroll={(e) => {
          const top = e.nativeEvent.contentOffset.y + insets.top;
          if (top > tabsY.current !== stuck) setStuck(!stuck);
          const y = top + 80;
          let a = 0;
          offsets.current.forEach((o, i) => { if (o <= y) a = i; });
          if (a !== activeCat) setActiveCat(a);
        }}
        contentContainerStyle={{ paddingBottom: 110 }}
      >
        <View style={{ height: 230 }}>
          <Photo uri={store.imageUrl} icon={store.partner.type === "shop" ? "basket" : "fork-knife"} style={{ position: "absolute", top: 0, bottom: 0, start: 0, end: 0 }} />
          <Row style={{ position: "absolute", top: insets.top + 10, start: 14, end: 14, justifyContent: "space-between" }}>
            <IconBtn light icon="caret-left" label={t("common.back")} onPress={back} />
            <HeartBtn storeId={store.id} />
          </Row>
        </View>

        <View style={{ backgroundColor: th.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, marginTop: -22, paddingHorizontal: 16, paddingTop: 18, paddingBottom: 6 }}>
          <T bold={800} size={25}>{store.name}</T>
          <T muted size={14} style={{ marginTop: 3 }}>{tr(store.cuisine)} · {tr(store.address)}</T>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, marginTop: 12 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
            <Stat icon="star" iconColor={th.accent} big={store.ratingCount ? num(store.rating, 1) : t("common.newVenue")} small={store.ratingCount ? `${num(store.ratingCount)} ${t("common.ratings")}` : t("common.noRatings")} />
            <Stat icon="timer" big={`${eta(etaFrom, etaTo)} ${t("common.min")}`} small={t("store.delivery")} />
            <Stat icon="moped" big={store.freeDelivery ? t("common.free") : `${money(deliveryFee(0, km, false, store.city.tariff), cur)}`} small={t("store.deliveryFee")} />
            <Stat icon="basket" big={money(store.minOrder, cur)} small={t("store.minOrder")} />
            {store.halal ? <Stat icon="seal-check" iconColor={th.primary} big={t("common.halal")} /> : null}
          </ScrollView>
          {store.promoText ? (
            <Hint icon="gift" style={{ marginTop: 12 }}>
              {tr(store.promoText)}
              {store.city.tariff.freeDeliveryFrom > 0 && !store.freeDelivery ? ` · ${t("store.freeFrom", { amount: money(store.city.tariff.freeDeliveryFrom, cur) })}` : ""}
            </Hint>
          ) : null}
          {!store.isOpen ? <Hint icon="lock" tone="warn" style={{ marginTop: 12 }}>{t("home.closed")}</Hint> : null}
        </View>

        <View onLayout={(e) => { tabsY.current = e.nativeEvent.layout.y; }} style={{ backgroundColor: th.card, borderBottomWidth: 1, borderBottomColor: th.line }}>{tabs(false)}</View>

        {cats.map((c, ci) => (
          <View key={c.id} onLayout={(e) => { offsets.current[ci] = e.nativeEvent.layout.y; }}>
            <T bold={800} size={20} style={{ paddingHorizontal: 16, paddingTop: 18, paddingBottom: 8 }}>{tr(c.name)}</T>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, paddingHorizontal: 16 }}>
              {c.items.map((it) => {
                const qty = ctl.qty(it.id);
                return (
                  <Pressable key={it.id} onPress={() => setOpen(it)} style={{ width: dishWidth, backgroundColor: th.card, borderRadius: 18, overflow: "hidden" }}>
                    <Photo uri={it.imageUrl} emoji={it.emoji} style={{ aspectRatio: 1 / 0.85, opacity: it.available ? 1 : 0.45 }} />
                    <View style={{ padding: 10, paddingTop: 8, flex: 1 }}>
                      <Price size={16} now={money(it.price, cur)} before={it.oldPrice ? money(it.oldPrice, cur) : undefined} />
                      <T size={14} numberOfLines={2} style={{ marginTop: 2 }}>{tr(it.name)}</T>
                      <T muted size={12} style={{ marginTop: 2, marginBottom: 8 }}>{tr(it.weightLabel)}</T>
                      <View style={{ flex: 1 }} />
                      {it.available ? null : <T muted bold={600} size={13} style={{ paddingVertical: 10 }}>{t("common.outOfStock")}</T>}
                      {it.available ? (
                        // A dish with sizes or extras opens its card, where they are chosen.
                        <Stepper qty={qty} label={qty ? qtyLabel(qty, it.unit) : t("common.add")} onInc={() => (hasOptions(it) ? setOpen(it) : ctl.add(it))} onDec={() => ctl.dec(it.id)} />
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}
      </ScrollView>
      {stuck ? (
        <View testID="menu-tabs" style={{ position: "absolute", top: 0, start: 0, end: 0, flexDirection: "row", alignItems: "center", paddingTop: insets.top, backgroundColor: th.card, borderBottomWidth: 1, borderBottomColor: th.line }}>
          <View style={{ paddingHorizontal: 14 }}><IconBtn icon="caret-left" label={t("common.back")} onPress={back} /></View>
          <View style={{ flex: 1 }}>{tabs(true)}</View>
        </View>
      ) : null}
      <CartBar currency={cur} />
      <ItemSheet item={open} currency={cur} ctl={ctl} store={{ id: store.id, slug: store.slug, name: store.name, currency: cur, isOpen: store.isOpen, halal: store.halal }} onClose={() => setOpen(null)} />
      {open ? null : <SwapSheet ctl={ctl} />}
    </View>
  );
}

function Stat({ icon, iconColor, big, small }: { icon: IconName; iconColor?: string; big: string; small?: string }) {
  const th = useTheme();
  return (
    <View style={{ justifyContent: "center", backgroundColor: th.control, borderRadius: 14, paddingVertical: 8, paddingHorizontal: 12 }}>
      <Row gap={4}>
        <Icon name={icon} size={17} weight={iconColor ? "fill" : "regular"} color={iconColor ?? th.muted} />
        <T bold size={15}>{big}</T>
      </Row>
      {small ? <T muted size={13}>{small}</T> : null}
    </View>
  );
}
