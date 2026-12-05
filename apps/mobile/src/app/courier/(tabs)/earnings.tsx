import { useQuery } from "@tanstack/react-query";
import { api, Card, Empty, intlLocale, Loading, PatternBg, Row, T, useMoney, useNum } from "@zarify/app-kit";
import { FlatList, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { type Earning, useCourierMe } from "../../../lib/courier";
import { useT } from "../../../lib/i18n";

const DAY = 86_400_000;

export default function Earnings() {
  const money = useMoney();
  const num = useNum();
  const { t, start, locale } = useT();
  const insets = useSafeAreaInsets();
  const currency = useCourierMe().data?.currency ?? "USD";
  const q = useQuery({ queryKey: ["courier", "earnings"], queryFn: () => api<Earning[]>("/courier/earnings") });
  if (q.isLoading) return <Loading />;
  const list = q.data ?? [];
  const startOfDay = new Date().setHours(0, 0, 0, 0);
  const sum = (from: number) => {
    const xs = list.filter((e) => new Date(e.updatedAt).getTime() >= from);
    return { n: xs.length, total: xs.reduce((a, e) => a + e.total, 0), tips: xs.reduce((a, e) => a + e.tip, 0) };
  };
  const periods = [
    { label: t("courier.earnings.today"), ...sum(startOfDay) },
    { label: t("courier.earnings.week"), ...sum(Date.now() - 7 * DAY) },
    { label: t("courier.earnings.all"), ...sum(0) },
  ];
  const date = (iso: string) => new Date(iso).toLocaleString(intlLocale(locale), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  return (
    <FlatList
      data={list}
      keyExtractor={(e) => e.id}
      refreshing={q.isRefetching}
      onRefresh={() => void q.refetch()}
      contentContainerStyle={{ paddingBottom: 30 }}
      ListHeaderComponent={
        <>
          <View style={{ padding: 16, paddingTop: insets.top + 12, paddingBottom: 22, borderBottomLeftRadius: 26, borderBottomRightRadius: 26, overflow: "hidden" }}>
            <PatternBg />
            <Text style={{ color: "rgba(255,255,255,.85)", textAlign: start }}>{t("courier.earnings.today")}</Text>
            <Text style={{ color: "#fff", fontSize: 34, fontWeight: "800", textAlign: start }}>{money(periods[0]!.total, currency)}</Text>
          </View>
          <Row gap={8} style={{ paddingHorizontal: 16, marginTop: 12 }}>
            {periods.map((p) => (
              <View key={p.label} style={{ flex: 1, backgroundColor: "#fff", borderRadius: 16, padding: 12 }}>
                <T muted size={12}>{p.label}</T>
                <T bold size={16}>{money(p.total, currency)}</T>
                <T muted size={12}>{t("courier.earnings.deliveries")}: {num(p.n)}</T>
              </View>
            ))}
          </Row>
          {!list.length ? <Empty emoji="🛵" title={t("courier.earnings.empty")} /> : null}
        </>
      }
      renderItem={({ item: e }) => (
        <Card style={{ marginBottom: 0, marginTop: 10 }}>
          <Row style={{ justifyContent: "space-between" }}>
            <View style={{ flex: 1 }}>
              <T bold>{t("courier.earnings.order", { n: num(e.number), store: e.store.name })}</T>
              <T muted size={12}>{date(e.updatedAt)}</T>
            </View>
            <View style={{ alignItems: "flex-end" }}>
              <T bold>{money(e.total, e.currency)}</T>
              {e.tip ? <T muted size={12}>{t("courier.earnings.tip")}: {money(e.tip, e.currency)}</T> : null}
            </View>
          </Row>
        </Card>
      )}
    />
  );
}
