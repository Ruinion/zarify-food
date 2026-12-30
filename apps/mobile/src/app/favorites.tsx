import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import type { CurrencyCode } from "@zarify/shared";
import { Bar, Chip, Empty, LoadError, Loading, Photo, Row, T, useMoney, useTheme } from "@zarify/app-kit";
import { api, type StoreCard as StoreCardT } from "../lib/api";
import { type FavoriteDish, useFavoriteDishes, useFavorites } from "../lib/favorites";
import { useT } from "../lib/i18n";
import { useSettings } from "../lib/state";
import { DishHeartBtn, StoreCard } from "../ui/parts";

/** Saved venues of the current city and saved dishes, most recently saved first. */
export default function Favorites() {
  const { t } = useT();
  const [tab, setTab] = useState<"venues" | "dishes">("venues");
  return (
    <View style={{ flex: 1 }}>
      <Bar title={t("favorites.title")} />
      <Row gap={8} style={{ paddingHorizontal: 16, paddingTop: 10 }}>
        <Chip label={t("favorites.tabs.venues")} on={tab === "venues"} onPress={() => setTab("venues")} />
        <Chip label={t("favorites.tabs.dishes")} on={tab === "dishes"} onPress={() => setTab("dishes")} />
      </Row>
      {tab === "venues" ? <Venues /> : <Dishes />}
    </View>
  );
}

function Venues() {
  const { t } = useT();
  const { city, address } = useSettings();
  const ids = useFavorites();
  const params = new URLSearchParams({ city, ...(address ? { lat: String(address.lat), lng: String(address.lng) } : {}) });
  const all = useQuery({
    queryKey: ["stores", "all", params.toString()],
    queryFn: async () => (await Promise.all(["restaurant", "shop"].map((type) => api<StoreCardT[]>(`/stores?${params}&type=${type}`)))).flat(),
  });
  const saved = ids.map((id) => all.data?.find((s) => s.id === id)).filter((s): s is StoreCardT => !!s);
  if (all.isLoading) return <Loading />;
  if (all.isError && !all.data) return <LoadError title={t("errors.network")} busy={all.isFetching} onRetry={() => void all.refetch()} />;
  if (!saved.length) return <Empty icon="heart" title={t("favorites.empty")} text={t("favorites.emptyHint")} />;
  return (
    <ScrollView contentContainerStyle={{ paddingTop: 14, paddingBottom: 30 }}>
      {saved.map((s) => <StoreCard key={s.id} s={s} />)}
    </ScrollView>
  );
}

function Dishes() {
  const { t } = useT();
  const { dishes, loading } = useFavoriteDishes();
  if (loading) return <Loading />;
  if (!dishes.length) return <Empty icon="heart" title={t("favorites.emptyDishes")} text={t("favorites.emptyDishesHint")} />;
  return (
    <ScrollView contentContainerStyle={{ paddingTop: 10, paddingBottom: 30 }}>
      <T muted size={13} style={{ paddingHorizontal: 16, marginBottom: 6, lineHeight: 18 }}>{t("favorites.dishesHint")}</T>
      {dishes.map((d) => <DishRow key={d.id} d={d} />)}
    </ScrollView>
  );
}

/** A saved dish: opens its card at its venue. */
function DishRow({ d }: { d: FavoriteDish }) {
  const th = useTheme();
  const money = useMoney();
  const { t, tr } = useT();
  const note = !d.store.isOpen ? t("home.closed") : !d.available ? t("common.outOfStock") : "";
  return (
    <Pressable
      onPress={() => router.push(`/store/${d.store.slug}?item=${d.id}`)}
      style={{ flexDirection: "row", alignItems: "center", gap: 12, marginHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: th.line }}
    >
      <Photo uri={d.imageUrl} emoji={d.emoji} style={{ width: 64, height: 64, borderRadius: 14, opacity: note ? 0.5 : 1 }} />
      <View style={{ flex: 1 }}>
        <T size={15} numberOfLines={2}>{tr(d.name)}</T>
        <T muted size={13} numberOfLines={1}>{d.store.name}</T>
        <T bold size={14}>
          {money(d.price, d.store.currency as CurrencyCode)}
          {note ? <T muted size={13}> · {note}</T> : null}
        </T>
      </View>
      <DishHeartBtn item={d} store={d.store} />
    </Pressable>
  );
}
