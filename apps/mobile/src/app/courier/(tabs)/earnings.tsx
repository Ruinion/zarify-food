import { formatDate } from "@zarify/shared";
import { useQuery } from "@tanstack/react-query";
import { api, Card, Empty, IconText, Loading, PatternBg, Row, T, useMoney, useNum, useTheme } from "@zarify/app-kit";
import { FlatList, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { type Earning, type Payouts, useCourierMe } from "../../../lib/courier";
import { useT } from "../../../lib/i18n";

const DAY = 86_400_000;

export default function Earnings() {
  const money = useMoney();
  const num = useNum();
  const { t, start, locale } = useT();
  const insets = useSafeAreaInsets();
  const th = useTheme();
  const me = useCourierMe().data;
  const currency = me?.currency ?? "USD";
  const q = useQuery({ queryKey: ["courier", "earnings"], queryFn: () => api<Earning[]>("/courier/earnings") });
  // Zarify couriers: what Zarify owes them for deliveries, bonuses and card tips, and what it has paid out.
  const pay = useQuery({ queryKey: ["courier", "payouts"], queryFn: () => api<Payouts>("/courier/payouts"), enabled: me?.kind === "platform" });
  const owed = Object.entries(pay.data?.balance ?? {}).filter(([, v]) => v > 0) as [Earning["currency"], number][];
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
  const date = (iso: string) => formatDate(iso, locale);

  return (
    <FlatList
      data={list}
      keyExtractor={(e) => e.id}
      refreshing={q.isRefetching}
      onRefresh={() => void Promise.all([q.refetch(), me?.kind === "platform" ? pay.refetch() : null])}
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
          {pay.data ? (
            <Card style={{ marginTop: 12, marginBottom: 0 }}>
              <Row style={{ justifyContent: "space-between" }}>
                <IconText icon="wallet" bold>{t("courier.earnings.owed")}</IconText>
                <T bold size={17} style={{ color: th.primary }}>{owed.length ? owed.map(([c, v]) => money(v, c)).join(" · ") : money(0, currency)}</T>
              </Row>
              <T muted size={12} style={{ marginTop: 4 }}>{t("courier.earnings.owedHint")}</T>
              {pay.data.payouts.slice(0, 5).map((p) => (
                <Row key={p.id} style={{ justifyContent: "space-between", marginTop: 8 }}>
                  <T muted size={13}>{date(p.createdAt)} · {t(`courier.earnings.methods.${p.method}`)}</T>
                  <T size={13}>{money(p.amount, p.currency)}</T>
                </Row>
              ))}
            </Card>
          ) : null}
          {!list.length ? <Empty icon="moped" title={t("courier.earnings.empty")} /> : null}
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
              {e.bonus ? <T muted size={12}>{t("courier.earnings.bonus")}: {money(e.bonus, e.currency)}</T> : null}
              {e.tip ? <T muted size={12}>{t("courier.earnings.tip")}: {money(e.tip, e.currency)}</T> : null}
            </View>
          </Row>
        </Card>
      )}
    />
  );
}
