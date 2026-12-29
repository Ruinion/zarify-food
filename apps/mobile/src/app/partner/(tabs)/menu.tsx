import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, Card, DRAG_CLOSES_KEYBOARD, Hint, Icon, Loading, PatternBg, Row, T, useMoney, useNum, useTheme } from "@zarify/app-kit";
import { useMemo, useState } from "react";
import { Pressable, SectionList, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useT } from "../../../lib/i18n";
import { type PartnerCategory, type PartnerMenuItem, usePartnerStores } from "../../../lib/partner";

export default function StopList() {
  const th = useTheme();
  const money = useMoney();
  const num = useNum();
  const { t, tr, start } = useT();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const { store } = usePartnerStores();
  const [q, setQ] = useState("");
  const key = ["partner", "menu", store?.id];
  const menu = useQuery({ queryKey: key, queryFn: () => api<PartnerCategory[]>(`/partner/stores/${store!.id}/menu`), enabled: !!store });
  const toggle = useMutation({
    mutationFn: (it: PartnerMenuItem) => api(`/partner/stores/${store!.id}/items/${it.id}`, { method: "PATCH", body: { available: !it.available } }),
    // Flip at once; roll back if the server refuses.
    onMutate: async (it) => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<PartnerCategory[]>(key);
      qc.setQueryData<PartnerCategory[]>(key, (cats) => cats?.map((c) => ({ ...c, items: c.items.map((x) => (x.id === it.id ? { ...x, available: !x.available } : x)) })));
      return { prev };
    },
    onError: (_e, _it, ctx) => qc.setQueryData(key, ctx?.prev),
    onSettled: () => void qc.invalidateQueries({ queryKey: key }),
  });

  const needle = q.trim().toLowerCase();
  const sections = useMemo(
    () =>
      (menu.data ?? [])
        .map((c) => ({ title: tr(c.name), data: c.items.filter((i) => !needle || Object.values(i.name).some((n) => n?.toLowerCase().includes(needle))) }))
        .filter((s) => s.data.length),
    [menu.data, needle, tr],
  );
  const out = (menu.data ?? []).reduce((a, c) => a + c.items.filter((i) => !i.available).length, 0);
  if (!store || menu.isLoading) return <Loading />;

  return (
    <SectionList
      sections={sections}
      keyExtractor={(i) => i.id}
      stickySectionHeadersEnabled={false}
      {...DRAG_CLOSES_KEYBOARD}
      contentContainerStyle={{ paddingBottom: 30 }}
      ListHeaderComponent={
        <>
          <View style={{ padding: 16, paddingTop: insets.top + 12, paddingBottom: 18, borderBottomLeftRadius: 26, borderBottomRightRadius: 26, overflow: "hidden" }}>
            <PatternBg />
            <Text style={{ color: "#fff", fontSize: 22, fontWeight: "800", textAlign: start }}>{t("partner.tabs.menu")}</Text>
            <Text style={{ color: "rgba(255,255,255,.85)", textAlign: start }}>{t("partner.menu.outCount", { n: num(out) })}</Text>
            <View style={{ backgroundColor: "#fff", borderRadius: 14, paddingHorizontal: 14, marginTop: 12, flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Icon name="magnifying-glass" size={20} color={th.muted} />
              <TextInput value={q} onChangeText={setQ} placeholder={t("partner.menu.search")} accessibilityLabel={t("partner.menu.search")} placeholderTextColor={th.muted} style={{ flex: 1, paddingVertical: 11, fontSize: 16, color: th.text, textAlign: start }} />
            </View>
          </View>
          <Hint style={{ margin: 16, marginBottom: 0 }}>{t("partner.menu.hint")}</Hint>
        </>
      }
      renderSectionHeader={({ section }) => <T bold size={18} style={{ marginHorizontal: 16, marginTop: 18, marginBottom: 2 }}>{section.title}</T>}
      renderItem={({ item: it }) => (
        <Card style={{ marginTop: 8, marginBottom: 0, paddingVertical: 10, opacity: it.available ? 1 : 0.75 }}>
          <Row>
            <Text style={{ fontSize: 26 }}>{it.emoji}</Text>
            <View style={{ flex: 1 }}>
              <T bold={600}>{tr(it.name)}</T>
              <T muted size={13}>{money(it.price, store.currency)}{it.weightLabel ? ` · ${tr(it.weightLabel)}` : ""}</T>
            </View>
            <Pressable
              accessibilityRole="switch"
              accessibilityState={{ checked: it.available }}
              accessibilityLabel={tr(it.name)}
              onPress={() => toggle.mutate(it)}
              style={{ alignItems: "center", gap: 3 }}
            >
              <View style={{ width: 46, height: 28, borderRadius: 14, backgroundColor: it.available ? th.primary : th.line, justifyContent: "center", paddingHorizontal: 3, alignItems: it.available ? "flex-end" : "flex-start" }}>
                <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: "#fff" }} />
              </View>
              <T size={11} style={{ color: it.available ? th.primary : th.danger }}>{it.available ? t("partner.menu.inStock") : t("partner.menu.outOfStock")}</T>
            </Pressable>
          </Row>
        </Card>
      )}
    />
  );
}
