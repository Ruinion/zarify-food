import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api, type StoreCard as StoreCardT } from "../../lib/api";
import { useT } from "../../lib/i18n";
import { useCity } from "../../lib/city";
import { Chip, DRAG_CLOSES_KEYBOARD, Empty, LoadError, Loading, SearchField, T, useTheme } from "@zarify/app-kit";
import { StoreCard } from "../../ui/parts";

export default function Search() {
  const th = useTheme();
  const { t } = useT();
  const insets = useSafeAreaInsets();
  const { id: city } = useCity();
  const [q, setQ] = useState("");
  const term = q.trim();
  const res = useQuery({
    queryKey: ["search", city, term],
    queryFn: () => api<StoreCardT[]>(`/stores?${new URLSearchParams({ city, q: term })}`),
    enabled: term.length >= 2,
  });

  return (
    <View style={{ flex: 1 }}>
      <View style={{ backgroundColor: th.card, paddingHorizontal: 14, paddingBottom: 10, paddingTop: insets.top + 10, borderBottomWidth: 1, borderBottomColor: th.line }}>
        <SearchField value={q} onChangeText={setQ} placeholder={t("search.placeholder")} autoFocus />
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }} {...DRAG_CLOSES_KEYBOARD}>
        {term.length < 2 ? (
          <>
            <T bold={800} size={21} style={{ padding: 16, paddingBottom: 10 }}>{t("search.popular")}</T>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, paddingHorizontal: 16 }}>
              {t("search.dishes").split("|").map((p) => <Chip key={p} label={p} onPress={() => setQ(p)} />)}
            </View>
          </>
        ) : res.isLoading ? (
          <Loading />
        ) : res.isError ? (
          <LoadError title={t("errors.network")} busy={res.isFetching} onRetry={() => void res.refetch()} />
        ) : res.data?.length ? (
          <>
            <T bold={800} size={21} style={{ padding: 16 }}>{t("search.places")}</T>
            {res.data.map((s) => <StoreCard key={s.id} s={s} />)}
          </>
        ) : (
          <Empty icon="smiley-meh" title={t("search.empty")} />
        )}
      </ScrollView>
    </View>
  );
}
