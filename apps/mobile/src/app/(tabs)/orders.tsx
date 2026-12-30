import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { ACTIVE_STATUSES, formatDate, pollMs } from "@zarify/shared";
import { api, type ApiError, type Order } from "../../lib/api";
import { errorText, useT } from "../../lib/i18n";
import { useAuth } from "../../lib/state";
import { Bar, Btn, Empty, Hint, LoadError, Loading, Row, T, useMoney, useNum, useTheme } from "@zarify/app-kit";
import { repeatOrder, statusTitle } from "../../lib/orders";

export default function Orders() {
  const th = useTheme();
  const money = useMoney();
  const num = useNum();
  const { t, tr, sep, locale } = useT();
  const signedIn = !!useAuth((s) => s.token);
  const q = useQuery({ queryKey: ["orders"], queryFn: () => api<Order[]>("/orders"), enabled: signedIn, refetchInterval: () => pollMs(15_000) });
  const [repeating, setRepeating] = useState<string | null>(null);
  const [failed, setFailed] = useState<{ id: string; code?: string } | null>(null);
  const repeat = async (o: Order) => {
    setRepeating(o.id);
    setFailed(null);
    await repeatOrder(o).catch((e: ApiError) => setFailed({ id: o.id, code: e.code }));
    setRepeating(null);
  };

  return (
    <View style={{ flex: 1 }}>
      <Bar title={t("order.history")} back={false} />
      {!signedIn ? (
        <Empty icon="key" title={t("profile.guestHint")} action={<Btn title={t("profile.signIn")} onPress={() => router.push("/login")} />} />
      ) : q.isLoading ? (
        <Loading />
      ) : q.isError && !q.data ? (
        <LoadError title={t("errors.network")} busy={q.isFetching} onRetry={() => void q.refetch()} />
      ) : !q.data?.length ? (
        <Empty icon="receipt" title={t("order.noOrders")} text={t("order.noOrdersHint")} action={<Btn title={t("order.toRestaurants")} onPress={() => router.navigate("/")} />} />
      ) : (
        <ScrollView refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} />} contentContainerStyle={{ paddingVertical: 6 }}>
          {q.data.map((o) => {
            const done = !ACTIVE_STATUSES.includes(o.status);
            const bad = o.status === "cancelled" || o.status === "rejected" || o.status === "failed_delivery";
            return (
              <Pressable key={o.id} onPress={() => router.push(`/order/${o.id}`)} style={{ backgroundColor: th.card, borderRadius: th.radius.card, marginHorizontal: 16, marginVertical: 5, padding: 14 }}>
                <Row style={{ alignItems: "flex-start" }}>
                  <T bold size={16} numberOfLines={2} style={{ flex: 1 }}>{o.store.name}</T>
                  <View style={{ flexShrink: 1, maxWidth: "60%", backgroundColor: bad ? th.dangerBg : done ? th.successBg : th.tint, borderRadius: 9, paddingVertical: 4, paddingHorizontal: 9 }}>
                    <T bold size={12} style={{ color: bad ? th.danger : done ? th.success : th.primaryDark }}>{statusTitle(t, o)}</T>
                  </View>
                </Row>
                <T muted size={13} style={{ marginTop: 4 }}>
                  {t("order.number", { n: num(o.number) })} · {formatDate(o.createdAt, locale)} · {money(o.total, o.currency)}
                </T>
                <T size={14} numberOfLines={2} style={{ marginTop: 6 }}>{o.items.map((i) => tr(i.name)).join(sep)}</T>
                {done ? (
                  <View style={{ flexDirection: "row", marginTop: 10 }}>
                    <Btn size="sm" kind="secondary" icon="arrows-clockwise" title={t("order.repeat")} loading={repeating === o.id} onPress={() => void repeat(o)} />
                  </View>
                ) : null}
                {failed?.id === o.id ? <Hint icon="warning-circle" tone="warn" style={{ marginTop: 10 }}>{errorText(t, failed.code)}</Hint> : null}
              </Pressable>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}
