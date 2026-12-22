import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { checkOptions, defaultOptions, intlTag, toggleOption, type CurrencyCode } from "@zarify/shared";
import type { MenuItem, MenuOptionGroup, StoreCard as StoreCardT } from "../lib/api";
import { type FavoriteDish, useFavoriteDishes, useFavorites, useToggleFavorite, useToggleFavoriteDish } from "../lib/favorites";
import { useT } from "../lib/i18n";
import { cartCount, cartSubtotal, lineKey, useCart, type CartOption } from "../lib/state";
import { Btn, Icon, type IconName, Photo, Row, Sheet, Stepper, T, useMoney, useNum, useTheme } from "@zarify/app-kit";

/** A quantity in the UI language: "1,5 кг" or "2". */
export function useQtyLabel() {
  const { t, locale } = useT();
  return (q: number, unit: "pcs" | "kg") => (unit === "kg" ? `${q.toLocaleString(intlTag(locale))} ${t("common.kg")}` : q.toLocaleString(intlTag(locale)));
}

export function StoreCard({ s }: { s: StoreCardT }) {
  const th = useTheme();
  const money = useMoney();
  const { t, tr } = useT();
  const num = useNum();
  return (
    <Pressable onPress={() => router.push(`/store/${s.slug}`)} style={{ marginHorizontal: 16, marginBottom: 18, backgroundColor: th.card, borderRadius: th.radius.card, overflow: "hidden", opacity: s.isOpen ? 1 : 0.6 }}>
      <View>
        <Photo uri={s.imageUrl} icon={s.type === "shop" ? "basket" : "fork-knife"} style={{ height: 150 }} />
        <Row gap={6} style={{ position: "absolute", top: 10, start: 10 }}>
          {s.promoText ? <Tag text={tr(s.promoText)} bg={th.accent} fg="#fff" /> : null}
          {s.halal ? <Tag icon="seal-check" text={t("common.halal")} bg={th.primary} fg="#fff" /> : null}
          {!s.isOpen ? <Tag text={t("home.closed")} bg="#fff" fg={th.danger} /> : null}
        </Row>
        <View style={{ position: "absolute", top: 8, end: 8 }}>
          <HeartBtn storeId={s.id} />
        </View>
        <View style={{ position: "absolute", bottom: 10, end: 10, flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "#fff", borderRadius: 10, paddingVertical: 4, paddingHorizontal: 9 }}>
          <Icon name="timer" size={14} color="#1B1F1D" />
          <Text style={{ fontWeight: "700", fontSize: 13, color: "#1B1F1D" }}>{s.etaMinutes[0]}–{s.etaMinutes[1]} {t("common.min")}</Text>
        </View>
      </View>
      <View style={{ paddingHorizontal: 14, paddingTop: 10, paddingBottom: 13 }}>
        <Row gap={4}>
          <T bold size={17} numberOfLines={1} style={{ flex: 1, marginEnd: 8 }}>{s.name}</T>
          <Icon name="star" weight="fill" size={15} color={th.accent} />
          <T bold size={14}>{!s.ratingCount ? t("common.newVenue") : <>{s.rating} <Text style={{ color: th.muted, fontWeight: "500" }}>({s.ratingCount > 999 ? t("common.thousands", { n: num(s.ratingCount / 1000, 1) }) : num(s.ratingCount)})</Text></>}</T>
        </Row>
        <T muted size={13} style={{ marginTop: 3 }} numberOfLines={1}>
          {tr(s.cuisine)} · {"$".repeat(s.priceLevel)} · {s.freeDelivery ? `${t("cart.delivery")} ${t("common.free").toLowerCase()}` : `${t("cart.delivery")} ${money(s.deliveryFeeFrom, s.currency)}+`}
        </T>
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
export function DishHeartBtn({ item, store }: { item: MenuItem; store: FavoriteDish["store"] }) {
  const on = useFavoriteDishes().dishes.some((d) => d.id === item.id);
  const toggle = useToggleFavoriteDish();
  return <Heart on={on} onToggle={() => toggle({ ...item, store }, !on)} />;
}

function Heart({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  const { t } = useT();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={on ? t("favorites.remove") : t("favorites.add")}
      accessibilityState={{ selected: on }}
      hitSlop={8}
      onPress={(e) => {
        e.stopPropagation?.();
        onToggle();
      }}
      style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(255,255,255,.95)", alignItems: "center", justifyContent: "center" }}
    >
      <Icon name="heart" weight={on ? "fill" : "regular"} size={20} color={on ? "#E0393E" : "#5b625f"} />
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
  const insets = useSafeAreaInsets();
  const n = cartCount(items);
  if (!n) return null;
  return (
    <View style={{ position: "absolute", start: 12, end: 12, bottom: aboveTabs ? 12 : insets.bottom + 12 }}>
      <Btn
        icon="shopping-cart" title={`${n} · ${storeName.length > 18 ? t("cart.title") : storeName}`}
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
  const [pending, setPending] = useState<{ item: MenuItem; options: CartOption[] } | null>(null);
  const line = (it: MenuItem, options: CartOption[]) => ({
    menuItemId: it.id, unit: it.unit, price: it.price + options.reduce((a, o) => a + o.price, 0),
    name: it.name, emoji: it.emoji, imageUrl: it.imageUrl, weightLabel: it.weightLabel, options,
  });
  const add = (it: MenuItem, options: CartOption[] = []) => {
    const ok = cart.add(store, line(it, options));
    if (!ok) setPending({ item: it, options });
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
    swapPrompt: pending?.item ?? null,
    confirmSwap: () => {
      if (pending) cart.add(store, line(pending.item, pending.options), true);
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

export function ItemSheet({ item, currency, ctl, store, onClose }: { item: MenuItem | null; currency: CurrencyCode; ctl: ReturnType<typeof useCartControls>; store: FavoriteDish["store"]; onClose: () => void }) {
  const th = useTheme();
  const money = useMoney();
  const { t, tr } = useT();
  const qtyLabel = useQtyLabel();
  const items = useCart((s) => s.items);
  const groups = item?.optionGroups ?? [];
  const [chosen, setChosen] = useState<string[]>([]);
  // Each dish opens on its defaults: the first option of every group that needs one.
  useEffect(() => setChosen(defaultOptions(item?.optionGroups ?? [])), [item]);
  if (!item) return null;
  const q = ctl.qty(item.id);
  const picked = checkOptions(groups, chosen);
  const options: CartOption[] = picked.ok ? picked.chosen.map(({ option }) => ({ id: option.id, name: option.name, price: option.price })) : [];
  return (
    <Sheet visible={!!item} onClose={onClose}>
      <ScrollView>
        <View>
          <Photo uri={item.imageUrl} emoji={item.emoji} style={{ height: 260, marginHorizontal: 12, borderRadius: 20 }} />
          <View style={{ position: "absolute", top: 10, end: 22 }}>
            <DishHeartBtn item={item} store={store} />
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
          {item.available && groups.length ? (
            <>
              {groups.map((g) => (
                <OptionGroupPicker key={g.id} group={g} chosen={chosen} currency={currency} onToggle={(id) => setChosen((c) => toggleOption(groups, c, id))} />
              ))}
              <Btn
                style={{ marginTop: 16 }}
                icon="shopping-cart"
                title={t("store.options.add")}
                right={money(item.price + (picked.ok ? picked.price : 0), currency)}
                disabled={!picked.ok}
                onPress={() => ctl.add(item, options)}
              />
              {q ? <T muted style={{ marginTop: 6, textAlign: "center" }}>{t("store.options.inCart", { n: qtyLabel(q, item.unit) })}</T> : null}
            </>
          ) : (
            <Row style={{ marginTop: 16 }}>
              <T bold size={24} style={{ flex: 1 }}>
                {money(item.price, currency)}
                {item.unit === "kg" ? <Text style={{ fontSize: 14, color: th.muted }}> {t("store.perKg")}</Text> : null}
              </T>
              <View style={{ width: 150 }}>
                {item.available ? (
                  <Stepper qty={q} label={q ? qtyLabel(q, item.unit) : t("common.add")} onInc={() => ctl.add(item)} onDec={() => ctl.dec(item.id)} />
                ) : (
                  <T muted bold>{t("common.outOfStock")}</T>
                )}
              </View>
            </Row>
          )}
          {q ? <Btn style={{ marginTop: 14 }} kind={groups.length ? "secondary" : undefined} title={t("store.toCart", { amount: money(cartSubtotal(items), currency) })} onPress={() => { onClose(); router.push("/cart"); }} /> : null}
        </View>
      </ScrollView>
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
      <Row style={{ justifyContent: "space-between", marginBottom: 4 }}>
        <T bold size={17}>{tr(group.name)}</T>
        <T muted size={13}>{rule}</T>
      </Row>
      {group.options.map((o) => {
        const on = chosen.includes(o.id);
        return (
          <Pressable
            key={o.id}
            disabled={!o.available}
            onPress={() => onToggle(o.id)}
            accessibilityRole={single ? "radio" : "checkbox"}
            accessibilityState={{ checked: on, disabled: !o.available }}
            style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: th.line, opacity: o.available ? 1 : 0.45 }}
          >
            <View style={{ width: 22, height: 22, borderRadius: single ? 11 : 6, borderWidth: 2, borderColor: on ? th.primary : th.line, backgroundColor: on ? th.primary : "transparent", alignItems: "center", justifyContent: "center" }}>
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
