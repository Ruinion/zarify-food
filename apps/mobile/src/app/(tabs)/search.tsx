import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api, type StoreCard as StoreCardT } from "../../lib/api";
import { useT } from "../../lib/i18n";
import { useSettings } from "../../lib/state";
import { Chip, Empty, Icon, Loading, T, useTheme } from "@zarify/app-kit";
import { StoreCard } from "../../ui/parts";

/** Brand names are the same in every language. */
const BRANDS = ["Korzinka", "EVOS", "Platan"];

export default function Search() {
  const th = useTheme();
  const { t, start } = useT();
  const insets = useSafeAreaInsets();
  const city = useSettings((s) => s.city);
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
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: th.background, borderRadius: 14, paddingHorizontal: 14 }}>
          <Icon name="magnifying-glass" size={20} color={th.muted} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder={t("search.placeholder")}
            placeholderTextColor={th.muted}
            autoFocus
            style={{ flex: 1, paddingVertical: 11, fontSize: 16, color: th.text, textAlign: start }}
          />
        </View>
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        {term.length < 2 ? (
          <>
            <T bold={800} size={21} style={{ padding: 16, paddingBottom: 6 }}>{t("search.popular")}</T>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, paddingHorizontal: 16 }}>
              {[...t("search.dishes").split("|"), ...BRANDS].map((p) => <Chip key={p} label={p} onPress={() => setQ(p)} />)}
            </View>
          </>
        ) : res.isLoading ? (
          <Loading />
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
