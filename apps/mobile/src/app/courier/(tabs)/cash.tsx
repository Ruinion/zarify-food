import { useQuery } from "@tanstack/react-query";
import { api, Card, Empty, Hint, intlLocale, Loading, PatternBg, Row, SumRow, T, useMoney, useNum } from "@zarify/app-kit";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { CashSummary } from "../../../lib/courier";
import { useT } from "../../../lib/i18n";

export default function Cash() {
  const money = useMoney();
  const num = useNum();
  const { t, start, locale } = useT();
  const insets = useSafeAreaInsets();
  const q = useQuery({ queryKey: ["courier", "cash"], queryFn: () => api<CashSummary>("/courier/cash") });
  const c = q.data;
  if (q.isLoading) return <Loading />;
  if (!c) return <Empty emoji="🤷" title={t("common.error")} />;
  const date = (iso: string) => new Date(iso).toLocaleString(intlLocale(locale), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  return (
    <ScrollView refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} />} contentContainerStyle={{ paddingBottom: 30 }}>
      <View style={{ padding: 16, paddingTop: insets.top + 12, paddingBottom: 22, borderBottomLeftRadius: 26, borderBottomRightRadius: 26, overflow: "hidden" }}>
        <PatternBg />
        <Text style={{ color: "rgba(255,255,255,.85)", textAlign: start }}>{t("courier.cash.open")}</Text>
        <Text style={{ color: "#fff", fontSize: 34, fontWeight: "800", textAlign: start }}>{money(c.openTotal, c.currency)}</Text>
        <Text style={{ color: "#fff", fontWeight: "700", marginTop: 4, textAlign: start }}>
          {c.to === "store" ? t("courier.cash.toStore", { name: c.storeName ?? "" }) : t("courier.cash.toPlatform")}
        </Text>
      </View>
      <Card style={{ marginTop: 12 }}>
        <SumRow label={t("courier.cash.onHand")} value={money(c.cashOnHand, c.currency)} />
        <SumRow label={t("courier.cash.limit")} value={money(c.cashLimit, c.currency)} />
      </Card>
      <Hint style={{ marginHorizontal: 16 }}>ℹ️ {t("courier.cash.hint")}</Hint>
      <Card>
        <T bold size={17} style={{ marginBottom: 4 }}>{t("courier.cash.byOrder")}</T>
        {c.open.length ? (
          c.open.map((e) => (
            <Row key={e.id} style={{ justifyContent: "space-between", paddingVertical: 6 }}>
              <View style={{ flex: 1 }}>
                <T>{e.orderNumber ? t("courier.cash.order", { n: num(e.orderNumber) }) : "—"}{e.storeName ? ` · ${e.storeName}` : ""}</T>
                <T muted size={12}>{date(e.createdAt)}</T>
              </View>
              <T bold>{money(e.amount, e.currency)}</T>
            </Row>
          ))
        ) : (
          <T muted>{t("courier.cash.empty")}</T>
        )}
      </Card>
      {c.handIns.length ? (
        <Card>
          <T bold size={17} style={{ marginBottom: 4 }}>{t("courier.cash.history")}</T>
          {c.handIns.map((h) => <SumRow key={h.id} label={date(h.createdAt)} value={money(h.amount, h.currency)} />)}
        </Card>
      ) : null}
    </ScrollView>
  );
}
