import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { ACTIVE_STATUSES } from "@zarify/shared";
import { api, type Order, type Promo, type StoreCard as StoreCardT } from "../../lib/api";
import { useT } from "../../lib/i18n";
import { useCity } from "../../lib/city";
import { useAuth, useSettings } from "../../lib/state";
import { Btn, Card, Chip, Empty, Gradient, Icon, type IconName, IconBtn, IconText, Li, LoadError, Loading, Logo, Photo, Row, Sheet, T, useNum, useTheme } from "@zarify/app-kit";
import { Hero } from "../../ui/hero";
import { CartBar, StoreCard, useEta } from "../../ui/parts";
import { StaffInvites } from "../../ui/staff-invites";

const CATS: [string, IconName][] = [["plov", "bowl-food"], ["shashlik", "skewer"], ["somsa", "somsa"], ["soup", "bowl-steam"], ["burger", "hamburger"], ["pizza", "pizza"], ["bake", "bread"], ["dessert", "cake"], ["coffee", "coffee"], ["iftar", "moon-stars"]];
const FILTER_ICONS: Record<Filter, IconName> = { top: "star", fast: "lightning", free: "moped", cheap: "tag" };
type Sort = "rec" | "rating" | "time" | "price";
type Filter = "top" | "fast" | "free" | "cheap";

export default function Home() {
  const th = useTheme();
  const { t, tr, start } = useT();
  const num = useNum();
  const eta = useEta();
  const address = useSettings((s) => s.address);
  const { city, id: cityId } = useCity();
  const signedIn = !!useAuth((s) => s.token);
  const [type, setType] = useState<"restaurant" | "shop">("restaurant");
  const [tag, setTag] = useState<string | null>(null);
  const [sort, setSort] = useState<Sort>("rec");
  const [filters, setFilters] = useState<Partial<Record<Filter, boolean>>>({});
  const [sortOpen, setSortOpen] = useState(false);

  const params = new URLSearchParams({ city: cityId, type, sort, ...(tag ? { tag } : {}), ...(address ? { lat: String(address.lat), lng: String(address.lng) } : {}) });
  const stores = useQuery({ queryKey: ["stores", params.toString()], queryFn: () => api<StoreCardT[]>(`/stores?${params}`) });
  const orders = useQuery({ queryKey: ["orders"], queryFn: () => api<Order[]>("/orders"), enabled: signedIn });
  const promos = useQuery({ queryKey: ["promos"], queryFn: () => api<Promo[]>("/promos") });
  // "On your first order" is no news to someone who has ordered.
  const ordered = !!orders.data?.some((o) => !["cancelled", "rejected", "failed_delivery"].includes(o.status));
  const banners = (promos.data ?? []).filter((p) => !(p.firstOrder && ordered));
  const active = orders.data?.find((o) => ACTIVE_STATUSES.includes(o.status));

  const list = useMemo(
    () =>
      (stores.data ?? []).filter(
        (s) => (!filters.top || s.rating >= 4.6) && (!filters.fast || s.distanceKm <= 1.5) && (!filters.free || s.freeDelivery) && (!filters.cheap || s.priceLevel === 1),
      ),
    [stores.data, filters],
  );
  const plain = !tag && !Object.values(filters).some(Boolean) && type === "restaurant";
  const near = plain ? (stores.data ?? []).filter((s) => s.distanceKm <= 1.3) : [];
  const currency = city?.currency ?? "USD";

  return (
    <View style={{ flex: 1 }}>
      <ScrollView refreshControl={<RefreshControl refreshing={stores.isRefetching} onRefresh={() => void stores.refetch()} />} contentContainerStyle={{ paddingBottom: 90 }}>
        <Hero compact>
          <Row>
            <Logo />
            <View style={{ flex: 1 }} />
            <IconBtn onDark icon={signedIn ? "user" : "sign-in"} label={signedIn ? t("tabs.profile") : t("profile.signIn")} onPress={() => router.push(signedIn ? "/profile" : "/login")} />
          </Row>
          <Pressable accessibilityRole="button" onPress={() => router.push("/address")} style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 6, minHeight: 48 }}>
            <Icon name="map-pin" size={24} weight="fill" color={th.accentLight} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: "rgba(255,255,255,.88)", fontSize: 12, textAlign: start }}>{t("home.deliverTo")}{city ? ` · ${tr(city.name)}` : ""}</Text>
              <Row gap={4}>
                <Text numberOfLines={1} style={{ flexShrink: 1, color: "#fff", fontSize: 16, fontWeight: "700", textAlign: start }}>{address?.street ?? t("home.chooseAddress")}</Text>
                <Icon name="caret-down" size={14} color="#fff" />
              </Row>
            </View>
          </Pressable>
          <Pressable accessibilityRole="search" onPress={() => router.push("/search")} style={{ marginTop: 6, backgroundColor: "#fff", borderRadius: 14, flexDirection: "row", alignItems: "center", gap: 8, minHeight: 46, paddingHorizontal: 14 }}>
            <Icon name="magnifying-glass" size={18} color={th.muted} />
            <Text style={{ color: th.muted, fontSize: 15 }}>{t("home.searchPlaceholder")}</Text>
          </Pressable>
          <View style={{ flexDirection: "row", backgroundColor: "rgba(255,255,255,.16)", borderRadius: 14, padding: 4, marginTop: 12 }}>
            {(["restaurant", "shop"] as const).map((k) => (
              <Pressable key={k} accessibilityRole="tab" aria-selected={type === k} onPress={() => { setType(k); setTag(null); }} style={{ flex: 1, flexDirection: "row", gap: 6, minHeight: 40, paddingHorizontal: 6, borderRadius: 11, backgroundColor: type === k ? "#fff" : "transparent", alignItems: "center", justifyContent: "center" }}>
                <Icon name={k === "restaurant" ? "fork-knife" : "basket"} size={18} color={type === k ? th.primaryDark : "#fff"} />
                <Text style={{ fontWeight: "600", fontSize: 15, color: type === k ? th.primaryDark : "#fff" }}>{k === "restaurant" ? t("home.restaurants") : t("home.shops")}</Text>
              </Pressable>
            ))}
          </View>
        </Hero>

        <StaffInvites />
        {active ? (
          <Pressable onPress={() => router.push(`/order/${active.id}`)}>
            <Card style={{ flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 2, borderColor: th.primary, marginTop: 12 }}>
              <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: th.tint, alignItems: "center", justifyContent: "center" }}>
                <Icon name={active.fulfillment === "pickup" ? "person-simple-walk" : "moped"} size={28} weight="duotone" color={th.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <T bold>{t(`order.${active.status}`)}</T>
                <T muted size={13}>{active.store.name} · {t("home.activeOrder", { n: num(active.number) })}</T>
              </View>
              <Icon name="caret-right" size={18} color={th.muted} />
            </Card>
          </Pressable>
        ) : null}

        {address && stores.data?.length && stores.data.every((s) => s.delivers === false) ? (
          <Card style={{ marginTop: 12, backgroundColor: th.newOrderBg }}>
            <IconText icon="map-pin" bold color={th.newOrderText}>{t("home.outOfZone")}</IconText>
            <T size={13} style={{ marginTop: 4, color: th.newOrderText }}>{t("home.outOfZoneText")}</T>
            <Btn size="sm" kind="outline" style={{ marginTop: 10 }} title={t("home.changeAddress")} onPress={() => router.push("/address")} />
          </Card>
        ) : null}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, padding: 16, paddingBottom: 8 }}>
          {type === "restaurant" ? (
            <Banner title={t("home.bannerIftar")} sub={t("home.bannerIftarSub")} icon="moon-stars" colors={["#2B2350", "#5B3F8C"]} onPress={() => setTag("iftar")} />
          ) : (
            <Banner title={t("home.bannerShop")} sub={t("home.bannerShopSub")} icon="carrot" colors={["#1B6B33", "#2F8747"]} onPress={() => router.push("/store/korzinka")} />
          )}
          {banners.map((p) => (
            <Banner key={p.code} title={tr(p.title)} sub={t("home.promoCode", { code: p.code })} icon={p.kind === "free_delivery" ? "moped" : p.weekday === 5 ? "mosque" : "gift"} colors={p.weekday === 5 ? ["#7A5600", "#A0730A"] : [th.primary, th.primaryDark]} />
          ))}
        </ScrollView>

        {type === "restaurant" ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingHorizontal: 16, paddingVertical: 8 }}>
            {CATS.map(([id, e]) => (
              <Pressable key={id} accessibilityRole="button" aria-selected={tag === id} onPress={() => setTag(tag === id ? null : id)} style={{ width: 70, alignItems: "center" }}>
                <View style={{ width: 70, height: 66, borderRadius: 20, backgroundColor: tag === id ? th.tint : th.card, borderWidth: 2, borderColor: tag === id ? th.primary : "transparent", alignItems: "center", justifyContent: "center", marginBottom: 6 }}>
                  <Icon name={e} size={34} weight="duotone" color={tag === id ? th.primary : th.primaryDark} />
                </View>
                <T bold={600} size={12} numberOfLines={1} style={{ textAlign: "center" }}>{t(`cats.${id}`)}</T>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingVertical: 8 }}>
          <Chip icon="sliders-horizontal" label={t("filters.sort")} on={sort !== "rec"} onPress={() => setSortOpen(true)} />
          {(["top", "fast", "free", "cheap"] as Filter[]).map((k) => (
            <Chip key={k} icon={FILTER_ICONS[k]} iconColor={k === "top" || k === "fast" ? th.accent : undefined} label={t(`filters.${k}`)} on={!!filters[k]} onPress={() => setFilters({ ...filters, [k]: !filters[k] })} />
          ))}
        </ScrollView>

        {near.length ? (
          <>
            <T bold={800} size={21} style={{ paddingHorizontal: 16, paddingTop: 12 }}>{t("home.fast")}</T>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 8 }}>
              {near.map((s) => (
                <Pressable key={s.id} onPress={() => router.push(`/store/${s.slug}`)} style={{ width: 150, backgroundColor: th.card, borderRadius: 16, overflow: "hidden" }}>
                  <Photo uri={s.imageUrl} style={{ height: 96, opacity: s.isOpen ? 1 : 0.5 }} />
                  <View style={{ padding: 10 }}>
                    <T bold size={14} numberOfLines={1}>{s.name}</T>
                    <Row gap={4} style={{ marginTop: 2 }}>
                      <Icon name="timer" size={14} color={th.muted} />
                      <T size={13}>{eta(...s.etaMinutes)}</T>
                      <View style={{ marginStart: 6 }}><Icon name="star" weight="fill" size={14} color={th.accent} /></View>
                      <T size={13}>{s.ratingCount ? num(s.rating, 1) : t("common.newVenue")}</T>
                    </Row>
                  </View>
                </Pressable>
              ))}
            </ScrollView>
          </>
        ) : null}

        <Row style={{ alignItems: "baseline", paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12 }}>
          <T bold={800} size={21} style={{ flex: 1 }}>{type === "shop" ? t("home.shopsNearby") : tag ? t(`cats.${tag}`) : t("home.allRestaurants")}</T>
          {list.length ? <T muted>{num(list.length)}</T> : null}
        </Row>
        {stores.isLoading ? <Loading /> : stores.isError ? <LoadError title={t("errors.network")} busy={stores.isFetching} onRetry={() => void stores.refetch()} /> : list.length ? list.map((s) => <StoreCard key={s.id} s={s} />) : (
          <Empty icon="magnifying-glass" title={t("home.nothing")} text={t("home.nothingHint")} />
        )}
      </ScrollView>
      <CartBar currency={currency} aboveTabs />

      <Sheet visible={sortOpen} onClose={() => setSortOpen(false)}>
        <View style={{ paddingHorizontal: 18, paddingBottom: 12 }}>
          <T bold size={22} style={{ marginBottom: 6 }}>{t("filters.sort")}</T>
          {(["rec", "rating", "time", "price"] as Sort[]).map((k, i, a) => (
            <Li key={k} title={t(`filters.${k}`)} last={i === a.length - 1} right={sort === k ? <Icon name="check" size={20} color={th.primary} /> : <View />} onPress={() => { setSort(k); setSortOpen(false); }} />
          ))}
        </View>
      </Sheet>
    </View>
  );
}

function Banner({ title, sub, icon, colors, onPress }: { title: string; sub: string; icon: IconName; colors: [string, string]; onPress?: () => void }) {
  const { start } = useT();
  return (
    <Pressable accessibilityRole={onPress ? "button" : undefined} disabled={!onPress} onPress={onPress} style={{ width: 280, minHeight: 128, gap: 8, borderRadius: 20, padding: 16, overflow: "hidden", justifyContent: "space-between", backgroundColor: colors[0] }}>
      <Gradient from={colors[0]} to={colors[1]} />
      <View style={{ position: "absolute", end: 12, bottom: 10, opacity: 0.9 }}>
        <Icon name={icon} size={64} weight="duotone" color="#fff" />
      </View>
      <Text style={{ color: "#fff", fontSize: 19, fontWeight: "700", marginEnd: 68, textAlign: start }}>{title}</Text>
      <Text style={{ color: "rgba(255,255,255,.9)", fontSize: 13, marginEnd: 68, textAlign: start }}>{sub}</Text>
    </Pressable>
  );
}
