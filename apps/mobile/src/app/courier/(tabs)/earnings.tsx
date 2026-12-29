import { CURRENCIES, type CurrencyCode, formatDate, maskPayoutAccount } from "@zarify/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiError, Btn, Card, Chip, Empty, Hint, IconText, Li, Loading, PatternBg, Row, Sheet, T, useMoney, useNum, useTheme } from "@zarify/app-kit";
import { router } from "expo-router";
import { useState } from "react";
import { FlatList, Pressable, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { type Earning, type Payouts, type PayoutRequest, useCourierMe } from "../../../lib/courier";
import { errorText, useT } from "../../../lib/i18n";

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
  // Shaeen Adolt couriers: what Shaeen Adolt owes them for deliveries, bonuses and card tips, and what it has paid out.
  const pay = useQuery({ queryKey: ["courier", "payouts"], queryFn: () => api<Payouts>("/courier/payouts"), enabled: me?.kind === "platform" });
  const owed = Object.entries(pay.data?.balance ?? {}).filter(([, v]) => v > 0) as [Earning["currency"], number][];
  const available = Object.entries(pay.data?.available ?? {}).filter(([, v]) => v > 0) as [CurrencyCode, number][];
  const [asking, setAsking] = useState(false);
  const qc = useQueryClient();
  const cancel = useMutation({
    mutationFn: (id: string) => api(`/courier/payout-requests/${id}/cancel`, { method: "POST" }),
    onSettled: () => void qc.invalidateQueries({ queryKey: ["courier", "payouts"] }),
  });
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
              {pay.data.account ? (
                <View style={{ marginTop: 8 }}>
                  <Li icon="credit-card" title={t("courier.earnings.account")} sub={maskPayoutAccount(pay.data.account)} onPress={() => router.push("/courier/payout-account")} last />
                </View>
              ) : (
                <Hint icon="credit-card" style={{ marginHorizontal: 0, marginTop: 10, marginBottom: 0 }}>{t("courier.earnings.accountNeeded")}</Hint>
              )}
              {available.length ? <T size={13} style={{ marginTop: 8 }}>{t("courier.earnings.available", { amount: available.map(([c, v]) => money(v, c)).join(" · ") })}</T> : null}
              {pay.data.account ? (
                available.length ? <Btn title={t("courier.earnings.request")} icon="wallet" style={{ marginTop: 10 }} onPress={() => setAsking(true)} /> : null
              ) : (
                <Btn title={t("courier.earnings.accountAdd")} kind="outline" icon="credit-card" style={{ marginTop: 10 }} onPress={() => router.push("/courier/payout-account")} />
              )}
              {pay.data.requests.length ? <T bold size={14} style={{ marginTop: 14 }}>{t("courier.earnings.requests")}</T> : null}
              {pay.data.requests.slice(0, 5).map((r) => (
                <RequestRow key={r.id} r={r} date={date(r.createdAt)} onCancel={() => cancel.mutate(r.id)} cancelling={cancel.isPending && cancel.variables === r.id} />
              ))}
              {cancel.error ? <T size={12} style={{ color: th.danger, marginTop: 4 }}>{errorText(t, (cancel.error as ApiError).code)}</T> : null}
              {pay.data.payouts.slice(0, 5).map((p) => (
                <Row key={p.id} style={{ justifyContent: "space-between", marginTop: 8 }}>
                  <T muted size={13}>{date(p.createdAt)} · {t(`courier.earnings.methods.${p.method}`)}</T>
                  <T size={13}>{money(p.amount, p.currency)}</T>
                </Row>
              ))}
            </Card>
          ) : null}
          {!list.length ? <Empty icon="moped" title={t("courier.earnings.empty")} /> : null}
          {asking && pay.data?.account && available.length ? <AskSheet visible onClose={() => setAsking(false)} available={available} account={maskPayoutAccount(pay.data.account)} /> : null}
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

/** One payout request: when, its state (and why it failed), the amount; a waiting one can be withdrawn. */
function RequestRow({ r, date, onCancel, cancelling }: { r: PayoutRequest; date: string; onCancel: () => void; cancelling: boolean }) {
  const { t } = useT();
  const money = useMoney();
  const th = useTheme();
  const color = r.status === "paid" ? "#15803D" : r.status === "failed" ? th.danger : r.status === "cancelled" ? th.muted : th.primary;
  return (
    <View style={{ marginTop: 8 }}>
      <Row style={{ justifyContent: "space-between" }}>
        <T muted size={13}>
          {date} · <Text style={{ color }}>{t(`courier.earnings.statuses.${r.status}`)}</Text>
        </T>
        <T size={13}>{money(r.amount, r.currency)}</T>
      </Row>
      {r.failReason ? <T muted size={12}>{r.failReason}</T> : null}
      {r.status === "requested" ? (
        <Pressable accessibilityRole="button" disabled={cancelling} onPress={onCancel} hitSlop={8}>
          <T size={13} style={{ color: th.primary, marginTop: 2, opacity: cancelling ? 0.5 : 1 }}>{t("courier.earnings.cancel")}</T>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Ask for (part of) what can be asked for, by transfer to the saved account. */
function AskSheet({ visible, onClose, available, account }: { visible: boolean; onClose: () => void; available: [CurrencyCode, number][]; account: string }) {
  const { t, start } = useT();
  const money = useMoney();
  const th = useTheme();
  const qc = useQueryClient();
  const [currency, setCurrency] = useState<CurrencyCode>(available[0]![0]);
  const max = available.find(([c]) => c === currency)?.[1] ?? 0;
  const scale = 10 ** CURRENCIES[currency].decimals;
  const [text, setText] = useState(String(max / scale));
  const amount = Math.round(Number(text.replace(",", ".").replace(/\s/g, "")) * scale);
  const ok = Number.isFinite(amount) && amount > 0 && amount <= max;
  const send = useMutation({
    mutationFn: () => api("/courier/payout-requests", { body: { currency, amount } }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["courier", "payouts"] });
      onClose();
    },
  });
  return (
    <Sheet visible={visible} onClose={onClose}>
      <View style={{ paddingHorizontal: 18, paddingBottom: 12 }}>
        <T bold size={18}>{t("courier.earnings.requestTitle")}</T>
        <T muted size={13} style={{ marginTop: 4 }}>{t("courier.earnings.requestHint", { account })}</T>
        {available.length > 1 ? (
          <Row gap={8} style={{ marginTop: 12, flexWrap: "wrap" }}>
            {available.map(([c, v]) => (
              <Chip
                key={c}
                label={money(v, c)}
                on={c === currency}
                onPress={() => {
                  setCurrency(c);
                  setText(String(v / 10 ** CURRENCIES[c].decimals));
                }}
              />
            ))}
          </Row>
        ) : null}
        <View style={{ backgroundColor: th.background, borderRadius: 14, paddingVertical: 8, paddingHorizontal: 14, marginTop: 12 }}>
          <T muted size={12}>{t("courier.earnings.amount")}</T>
          <TextInput testID="payout-amount" value={text} onChangeText={setText} keyboardType="decimal-pad" style={{ fontSize: 20, fontWeight: "700", color: th.text, paddingVertical: 2, textAlign: start }} />
        </View>
        <T muted size={12} style={{ marginTop: 4 }}>{t("courier.earnings.max", { amount: money(max, currency) })}</T>
        {send.error ? <Hint icon="warning-circle" tone="warn" style={{ marginHorizontal: 0, marginBottom: 0 }}>{errorText(t, (send.error as ApiError).code)}</Hint> : null}
        <Btn title={t("courier.earnings.send")} disabled={!ok} loading={send.isPending} style={{ marginTop: 14 }} onPress={() => send.mutate()} />
      </View>
    </Sheet>
  );
}
