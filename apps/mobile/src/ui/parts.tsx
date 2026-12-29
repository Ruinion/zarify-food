import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { checkOptions, defaultOptions, intlTag, lineTotal, quantityStep, toggleOption, type CurrencyCode } from "@zarify/shared";
import type { MenuItem, MenuOptionGroup, StoreCard as StoreCardT } from "../lib/api";
import { type FavoriteDish, useFavoriteDishes, useFavorites, useToggleFavorite, useToggleFavoriteDish } from "../lib/favorites";
import { useT } from "../lib/i18n";
import { cartCount, cartSubtotal, lineKey, useAuth, useCart, type CartOption } from "../lib/state";
import { Btn, Icon, type IconName, IconText, Photo, Row, Sheet, Stepper, T, useMoney, useNum, useTheme } from "@zarify/app-kit";

/** A quantity in the UI language: "1,5 кг" or "2". */
export function useQtyLabel() {
  const { t, locale } = useT();
  return (q: number, unit: "pcs" | "kg") => (unit === "kg" ? `${q.toLocaleString(intlTag(locale))} ${t("common.kg")}` : q.toLocaleString(intlTag(locale)));
}

/** Minutes until delivery, "22–32", in the UI language's digits. */
export function useEta() {
  const num = useNum();
  return (from: number, to: number) => `${num(from)}–${num(to)}`;
}

/** An item's price, with the price before the discount crossed out in front. */
export function Price({ now, before, size = 15 }: { now: string; before?: string; size?: number }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "baseline", flexWrap: "wrap", columnGap: 6 }}>
      <T bold size={size}>{now}</T>
      {before ? <T muted size={size - 2} style={{ textDecorationLine: "line-through" }}>{before}</T> : null}
    </View>
  );
}

export function StoreCard({ s }: { s: StoreCardT }) {
  const th = useTheme();
  const money = useMoney();
  const { t, tr } = useT();
  const num = useNum();
  const eta = useEta();
  return (
    <Pressable onPress={() => router.push(`/store/${s.slug}`)} style={({ pressed }) => ({ marginHorizontal: 16, marginBottom: 16, backgroundColor: th.card, borderRadius: th.radius.card, overflow: "hidden", opacity: pressed ? 0.9 : 1 })}>
      <View>
        {/* A closed venue is dimmed in its photo only: its name and prices stay readable. */}
        <Photo uri={s.imageUrl} icon={s.type === "shop" ? "basket" : "fork-knife"} style={{ height: 150, opacity: s.isOpen ? 1 : 0.5 }} />
        <Row gap={6} style={{ position: "absolute", top: 10, start: 10, end: 58, flexWrap: "wrap" }}>
          {s.promoText ? <Tag text={tr(s.promoText)} bg={th.accent} fg={th.onAccent} /> : null}
          {s.halal ? <Tag icon="seal-check" text={t("common.halal")} bg={th.primary} fg="#fff" /> : null}
          {!s.isOpen ? <Tag text={t("home.closed")} bg="#fff" fg={th.danger} /> : null}
        </Row>
        <View style={{ position: "absolute", top: 8, end: 8 }}>
          <HeartBtn storeId={s.id} />
        </View>
        <View style={{ position: "absolute", bottom: 10, end: 10, flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "#fff", borderRadius: 10, paddingVertical: 4, paddingHorizontal: 9 }}>
          <Icon name="timer" size={14} color="#1B1F1D" />
          <Text style={{ fontWeight: "700", fontSize: 13, color: "#1B1F1D" }}>{eta(...s.etaMinutes)} {t("common.min")}</Text>
        </View>
      </View>
      <View style={{ paddingHorizontal: 14, paddingTop: 10, paddingBottom: 13 }}>
        <Row gap={4} style={{ alignItems: "flex-start" }}>
          <T bold size={17} numberOfLines={2} style={{ flex: 1, marginEnd: 8 }}>{s.name}</T>
          <Icon name="star" weight="fill" size={15} color={th.accent} style={{ marginTop: 2 }} />
          <T bold size={14}>{!s.ratingCount ? t("common.newVenue") : <>{num(s.rating, 1)} <Text style={{ color: th.muted, fontWeight: "500" }}>({s.ratingCount > 999 ? t("common.thousands", { n: num(s.ratingCount / 1000, 1) }) : num(s.ratingCount)})</Text></>}</T>
        </Row>
        <T muted size={13} style={{ marginTop: 3 }} numberOfLines={1}>
          {tr(s.cuisine)} · {"$".repeat(s.priceLevel)}
        </T>
        <IconText icon="moped" size={13} muted style={{ marginTop: 4 }}>
          {s.freeDelivery ? `${t("cart.delivery")} ${t("common.free").toLowerCase()}` : `${t("cart.delivery")} ${money(s.deliveryFeeFrom, s.currency)}+`}
        </IconText>
      </View>
    </Pressable>
  );
}

/** Save or unsave a venue. */
export function HeartBtn({ storeId }: { storeId: string }) {
  const on = useFavorites().includes(storeId);
  const toggle = useToggleFavorite();
  return <Heart on={on} onToggle={() => toggle(storeId, !on)} />;
}

/** Save or unsave a dish, with its venue. */
export function DishHeartBtn({ item, store, onSignIn }: { item: MenuItem; store: FavoriteDish["store"]; /** A guest is being sent to sign in. */ onSignIn?: () => void }) {
  const signedIn = !!useAuth((s) => s.token);
  const on = useFavoriteDishes().dishes.some((d) => d.id === item.id);
  const toggle = useToggleFavoriteDish();
  return <Heart on={on} onToggle={() => { if (!signedIn) onSignIn?.(); toggle({ ...item, store }, !on); }} />;
}

function Heart({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  const th = useTheme();
  const { t } = useT();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={on ? t("favorites.remove") : t("favorites.add")}
      aria-selected={on}
      hitSlop={6}
      onPress={(e) => {
        e.stopPropagation?.();
        onToggle();
      }}
      style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(255,255,255,.95)", alignItems: "center", justifyContent: "center" }}
    >
      <Icon name="heart" weight={on ? "fill" : "regular"} size={20} color={on ? th.danger : th.muted} />
    </Pressable>
  );
}

export function Tag({ text, icon, bg, fg }: { text: string; icon?: IconName; bg: string; fg: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: bg, borderRadius: 9, paddingVertical: 4, paddingHorizontal: 8 }}>
      {icon ? <Icon name={icon} size={14} color={fg} /> : null}
      <Text style={{ color: fg, fontSize: 12, fontWeight: "700" }}>{text}</Text>
    </View>
  );
}

/** Floating "cart: n · store · total" bar shown when the cart has items. */
export function CartBar({ currency, aboveTabs }: { currency: CurrencyCode; aboveTabs?: boolean }) {
  const items = useCart((s) => s.items);
  const storeName = useCart((s) => s.storeName);
  const money = useMoney();
  const { t } = useT();
  const num = useNum();
  const insets = useSafeAreaInsets();
  const n = cartCount(items);
  if (!n) return null;
  return (
    <View style={{ position: "absolute", start: 12, end: 12, bottom: aboveTabs ? 12 : insets.bottom + 12 }}>
      <Btn
        icon="shopping-cart" title={`${num(n)} · ${storeName.length > 18 ? t("cart.title") : storeName}`}
        right={money(cartSubtotal(items), currency)}
        onPress={() => router.push("/cart")}
        style={{ shadowColor: "#000", shadowOpacity: 0.2, shadowRadius: 12, shadowOffset: { width: 0, height: 8 }, elevation: 6 }}
      />
    </View>
  );
}

/** Add/remove control bound to the cart; asks before switching store. */
export function useCartControls(store: { id: string; name: string }) {
  const cart = useCart();
  const [pending, setPending] = useState<{ item: MenuItem; options: CartOption[]; quantity?: number } | null>(null);
  const line = (it: MenuItem, options: CartOption[]) => ({
    menuItemId: it.id, unit: it.unit, price: it.price + options.reduce((a, o) => a + o.price, 0),
    name: it.name, emoji: it.emoji, imageUrl: it.imageUrl, weightLabel: it.weightLabel, options,
  });
  const add = (it: MenuItem, options: CartOption[] = [], quantity?: number) => {
    const ok = cart.add(store, line(it, options), false, quantity);
    if (!ok) setPending({ item: it, options, quantity });
  };
  const here = cart.storeId === store.id ? Object.entries(cart.items) : [];
  /** How much of a dish is in the cart, with any options. */
  const qty = (id: string) => here.reduce((a, [, l]) => a + (l.menuItemId === id ? l.quantity : 0), 0);
  return {
    add,
    /** Take one step off the dish: off its latest line when it is in the cart with several choices of options. */
    dec: (id: string) => {
      const last = here.filter(([, l]) => l.menuItemId === id).pop();
      if (last) cart.dec(last[0]);
    },
    qty,
    /** How much of a dish is in the cart with exactly these options, and taking one step off it. */
    lineQty: (id: string, options: CartOption[]) => (cart.storeId === store.id ? (cart.items[lineKey({ menuItemId: id, options })]?.quantity ?? 0) : 0),
    decLine: (id: string, options: CartOption[]) => cart.dec(lineKey({ menuItemId: id, options })),
    swapPrompt: pending?.item ?? null,
    confirmSwap: () => {
      if (pending) cart.add(store, line(pending.item, pending.options), true, pending.quantity);
      setPending(null);
    },
    cancelSwap: () => setPending(null),
    otherStoreName: cart.storeName,
  };
}

/** Whether a dish has sizes or extras to choose: it opens its card instead of going straight to the cart. */
export const hasOptions = (it: MenuItem) => !!it.optionGroups?.length;

export function SwapSheet({ ctl }: { ctl: ReturnType<typeof useCartControls> }) {
  const { t } = useT();
  return (
    <Sheet visible={!!ctl.swapPrompt} onClose={ctl.cancelSwap}>
      <View style={{ padding: 18, gap: 8 }}>
        <T bold size={22}>{t("store.swapTitle")}</T>
        <T muted style={{ marginBottom: 10, lineHeight: 21 }}>{t("store.swapText", { name: ctl.otherStoreName })}</T>
        <Btn title={t("store.swapConfirm")} onPress={ctl.confirmSwap} />
        <Btn title={t("store.swapKeep")} kind="secondary" onPress={ctl.cancelSwap} />
      </View>
    </Sheet>
  );
}

/**
 * A dish's card. − and + choose how many to add; once these options are in the cart, they change the cart itself,
 * and the button goes on to it.
 */
export function ItemSheet({ item, currency, ctl, store, onClose }: { item: MenuItem | null; currency: CurrencyCode; ctl: ReturnType<typeof useCartControls>; store: FavoriteDish["store"]; onClose: () => void }) {
  const th = useTheme();
  const money = useMoney();
  const { t, tr } = useT();
  const qtyLabel = useQtyLabel();
  const items = useCart((s) => s.items);
  const groups = item?.optionGroups ?? [];
  const [chosen, setChosen] = useState<string[]>([]);
  const step = quantityStep(item?.unit ?? "pcs");
  const [count, setCount] = useState(step);
  // Each dish opens on its defaults: the first option of every group that needs one, and one of it.
  useEffect(() => {
    setChosen(defaultOptions(item?.optionGroups ?? []));
    setCount(step);
  }, [item]);
  if (!item) return null;
  const picked = checkOptions(groups, chosen);
  const options: CartOption[] = picked.ok ? picked.chosen.map(({ option }) => ({ id: option.id, name: option.name, price: option.price })) : [];
  const inCart = picked.ok ? ctl.lineQty(item.id, options) : 0;
  const all = ctl.qty(item.id);
  const n = inCart || count;
  const price = item.price + (picked.ok ? picked.price : 0);
  const add = () => {
    ctl.add(item, options, count);
    setCount(step);
  };
  const footer = item.available ? (
    <View style={{ gap: 10 }}>
      <Row>
        <View style={{ flex: 1 }}>
          <T bold size={24}>{money(lineTotal(price, n), currency)}</T>
          {item.unit === "kg" ? <T muted size={13}>{money(price, currency)}{t("store.perKg")}</T> : null}
        </View>
        <View style={{ width: 150 }}>
          <Stepper
            light
            qty={n}
            label={qtyLabel(n, item.unit)}
            dec={n > step ? undefined : inCart ? "remove" : "off"}
            onInc={() => (inCart ? ctl.add(item, options) : setCount(count + step))}
            onDec={() => (inCart ? ctl.decLine(item.id, options) : setCount(count - step))}
          />
        </View>
      </Row>
      {inCart ? (
        <Btn title={t("store.toCart", { amount: money(cartSubtotal(items), currency) })} onPress={() => { onClose(); router.push("/cart"); }} />
      ) : (
        <Btn icon="shopping-cart" title={t("store.options.add")} disabled={!picked.ok} onPress={add} />
      )}
      {all > inCart ? <T muted size={13} style={{ textAlign: "center" }}>{t("store.options.inCart", { n: qtyLabel(all, item.unit) })}</T> : null}
    </View>
  ) : <T muted bold style={{ textAlign: "center", paddingVertical: 8 }}>{t("common.outOfStock")}</T>;
  return (
    <Sheet visible={!!item} onClose={onClose} footer={footer}>
      <ScrollView>
        <View>
          <Photo uri={item.imageUrl} emoji={item.emoji} style={{ height: 220, marginHorizontal: 12, borderRadius: 20 }} />
          <View style={{ position: "absolute", top: 10, end: 22 }}>
            <DishHeartBtn item={item} store={store} onSignIn={onClose} />
          </View>
        </View>
        <View style={{ padding: 18, gap: 6 }}>
          <T bold size={22}>{tr(item.name)}</T>
          <T muted>{tr(item.weightLabel)}</T>
          {item.description ? <T style={{ lineHeight: 21, marginTop: 4 }}>{tr(item.description)}</T> : null}
          {store.halal ? (
            <Row gap={8} style={{ marginTop: 8 }}>
              <Tag icon="seal-check" text={t("common.halal")} bg={th.tint} fg={th.primaryDark} />
            </Row>
          ) : null}
          {item.available ? groups.map((g) => (
            <OptionGroupPicker key={g.id} group={g} chosen={chosen} currency={currency} onToggle={(id) => setChosen((c) => toggleOption(groups, c, id))} />
          )) : null}
        </View>
      </ScrollView>
      {/* Inside this sheet: an iPhone does not open a second one beside it. */}
      <SwapSheet ctl={ctl} />
    </Sheet>
  );
}

/** One group of a dish's options: a single choice (radio buttons) or several (check boxes). */
function OptionGroupPicker({ group, chosen, currency, onToggle }: { group: MenuOptionGroup; chosen: string[]; currency: CurrencyCode; onToggle: (id: string) => void }) {
  const th = useTheme();
  const money = useMoney();
  const { t, tr } = useT();
  const single = group.max === 1;
  const rule = group.min === group.max ? t("store.options.exactly", { n: group.min }) : group.min === 0 ? t("store.options.upTo", { n: group.max }) : t("store.options.range", { min: group.min, max: group.max });
  return (
    <View style={{ marginTop: 14 }} accessibilityRole={single ? "radiogroup" : undefined} accessibilityLabel={tr(group.name)}>
      <Row style={{ alignItems: "baseline", marginBottom: 4 }}>
        <T bold size={17} style={{ flex: 1 }}>{tr(group.name)}</T>
        <T muted size={13} style={{ flexShrink: 1 }}>{rule}</T>
      </Row>
      {group.options.map((o) => {
        const on = chosen.includes(o.id);
        return (
          <Pressable
            key={o.id}
            disabled={!o.available}
            onPress={() => onToggle(o.id)}
            accessibilityRole={single ? "radio" : "checkbox"}
            aria-checked={on}
            style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 46, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: th.line, opacity: o.available ? 1 : 0.6 }}
          >
            <View style={{ width: 22, height: 22, borderRadius: single ? 11 : 6, borderWidth: 2, borderColor: on ? th.primary : "#8B938E", backgroundColor: on ? th.primary : "transparent", alignItems: "center", justifyContent: "center" }}>
              {on ? <Icon name="check" size={14} color="#fff" /> : null}
            </View>
            <T style={{ flex: 1 }}>{tr(o.name)}</T>
            <T muted>{o.available ? (o.price ? `+${money(o.price, currency)}` : "") : t("common.outOfStock")}</T>
          </Pressable>
        );
      })}
    </View>
  );
}
