import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiError, Card, DRAG_CLOSES_KEYBOARD, Empty, Hint, LoadError, Loading, Row, SearchField, T, Toggle, useMoney, useNum, useTheme } from "@zarify/app-kit";
import { useMemo, useState } from "react";
import { Pressable, SectionList, Text, View } from "react-native";
import { errorText, useT } from "../../../lib/i18n";
import { type PartnerCategory, type PartnerMenuItem, usePartnerStores } from "../../../lib/partner";
import { Hero } from "../../../ui/hero";

export default function StopList() {
  const th = useTheme();
  const money = useMoney();
  const num = useNum();
  const { t, tr, start } = useT();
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
  if (!menu.data) return <LoadError busy={menu.isFetching} onRetry={() => void menu.refetch()} />;

  return (
    <SectionList
      sections={sections}
      keyExtractor={(i) => i.id}
      stickySectionHeadersEnabled={false}
      {...DRAG_CLOSES_KEYBOARD}
      contentContainerStyle={{ paddingBottom: 30 }}
      ListHeaderComponent={
        <>
          <Hero compact>
            <Text style={{ color: "#fff", fontSize: 22, fontWeight: "800", textAlign: start }}>{t("partner.tabs.menu")}</Text>
            <Text style={{ color: "rgba(255,255,255,.88)", textAlign: start }}>{t("partner.menu.outCount", { n: num(out) })}</Text>
            <SearchField value={q} onChangeText={setQ} placeholder={t("partner.menu.search")} style={{ backgroundColor: "#fff", marginTop: 12 }} />
          </Hero>
          <Hint icon="info" style={{ margin: 16, marginBottom: 0 }}>{t("partner.menu.hint")}</Hint>
          {toggle.error ? <Hint icon="warning-circle" tone="warn" style={{ margin: 16, marginBottom: 0 }}>{errorText(t, (toggle.error as ApiError).code)}</Hint> : null}
          {needle && !sections.length ? <Empty icon="magnifying-glass" title={t("search.nothing", { q: q.trim() })} /> : null}
        </>
      }
      renderSectionHeader={({ section }) => <T bold size={18} style={{ marginHorizontal: 16, marginTop: 18, marginBottom: 2 }}>{section.title}</T>}
      renderItem={({ item: it }) => (
        <Card style={{ marginTop: 8, marginBottom: 0, paddingVertical: 10 }}>
          <Row>
            <Text style={{ fontSize: 26, opacity: it.available ? 1 : 0.5 }}>{it.emoji}</Text>
            <View style={{ flex: 1 }}>
              <T bold={600}>{tr(it.name)}</T>
              <T muted size={13}>{money(it.price, store.currency)}{it.weightLabel ? ` · ${tr(it.weightLabel)}` : ""}</T>
            </View>
            <Pressable
              accessibilityRole="switch"
              aria-checked={it.available}
              accessibilityLabel={tr(it.name)}
              onPress={() => toggle.mutate(it)}
              hitSlop={6}
              style={{ alignItems: "center", gap: 3, minWidth: 78 }}
            >
              <Toggle on={it.available} />
              <T bold={600} size={12} style={{ color: it.available ? th.primary : th.danger }}>{it.available ? t("partner.menu.inStock") : t("partner.menu.outOfStock")}</T>
            </Pressable>
          </Row>
        </Card>
      )}
    />
  );
}
