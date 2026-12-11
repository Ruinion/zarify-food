import { useQuery } from "@tanstack/react-query";
import { Bar, Empty, Loading } from "@zarify/app-kit";
import { ScrollView, View } from "react-native";
import { api, type StoreCard as StoreCardT } from "../lib/api";
import { useFavorites } from "../lib/favorites";
import { useT } from "../lib/i18n";
import { useSettings } from "../lib/state";
import { StoreCard } from "../ui/parts";

/** Saved venues of the current city, most recently saved first. */
export default function Favorites() {
  const { t } = useT();
  const { city, address } = useSettings();
  const ids = useFavorites();
  const params = new URLSearchParams({ city, ...(address ? { lat: String(address.lat), lng: String(address.lng) } : {}) });
  const all = useQuery({
    queryKey: ["stores", "all", params.toString()],
    queryFn: async () => (await Promise.all(["restaurant", "shop"].map((type) => api<StoreCardT[]>(`/stores?${params}&type=${type}`)))).flat(),
  });
  const saved = ids.map((id) => all.data?.find((s) => s.id === id)).filter((s): s is StoreCardT => !!s);
  return (
    <View style={{ flex: 1 }}>
      <Bar title={t("favorites.title")} />
      {all.isLoading ? <Loading /> : !saved.length ? (
        <Empty icon="heart" title={t("favorites.empty")} text={t("favorites.emptyHint")} />
      ) : (
        <ScrollView contentContainerStyle={{ paddingTop: 14, paddingBottom: 30 }}>
          {saved.map((s) => <StoreCard key={s.id} s={s} />)}
        </ScrollView>
      )}
    </View>
  );
}
