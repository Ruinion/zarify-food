import { formatDate } from "@zarify/shared";
import { useQuery } from "@tanstack/react-query";
import { api, Card, Hint, LoadError, Loading, Row, SumRow, T, useMoney, useNum } from "@zarify/app-kit";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import type { CashSummary } from "../../../lib/courier";
import { useT } from "../../../lib/i18n";
import { Hero } from "../../../ui/hero";

export default function Cash() {
  const money = useMoney();
  const num = useNum();
  const { t, start, locale } = useT();
  const q = useQuery({ queryKey: ["courier", "cash"], queryFn: () => api<CashSummary>("/courier/cash") });
  const c = q.data;
  if (q.isLoading) return <Loading />;
  if (!c) return <LoadError busy={q.isFetching} onRetry={() => void q.refetch()} />;
  const date = (iso: string) => formatDate(iso, locale);

  return (
    <ScrollView refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} />} contentContainerStyle={{ paddingBottom: 30 }}>
      <Hero>
        <Text style={{ color: "rgba(255,255,255,.88)", textAlign: start }}>{t("courier.cash.open")}</Text>
        <Text style={{ color: "#fff", fontSize: 34, fontWeight: "800", textAlign: start }}>{money(c.openTotal, c.currency)}</Text>
        <Text style={{ color: "#fff", fontWeight: "700", marginTop: 4, textAlign: start }}>
          {c.to === "store" ? t("courier.cash.toStore", { name: c.storeName ?? "" }) : t("courier.cash.toPlatform")}
        </Text>
      </Hero>
      <Card style={{ marginTop: 12 }}>
        <SumRow label={t("courier.cash.onHand")} value={money(c.cashOnHand, c.currency)} />
        <SumRow label={t("courier.cash.limit")} value={money(c.cashLimit, c.currency)} />
      </Card>
      <Hint icon="info" style={{ marginHorizontal: 16, marginVertical: 6 }}>{t("courier.cash.hint")}</Hint>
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
