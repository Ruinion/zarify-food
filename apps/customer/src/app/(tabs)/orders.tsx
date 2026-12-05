import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { ACTIVE_STATUSES } from "@zarify/shared";
import { api, type Order } from "../../lib/api";
import { useT } from "../../lib/i18n";
import { useAuth } from "../../lib/state";
import { Bar, Btn, Empty, Loading, Row, T } from "../../ui/kit";
import { useMoney, useTheme } from "../../ui/theme";
import { repeatOrder, statusTitle } from "../../lib/orders";

export default function Orders() {
  const th = useTheme();
  const money = useMoney();
  const { t, tr, locale } = useT();
  const signedIn = !!useAuth((s) => s.token);
  const q = useQuery({ queryKey: ["orders"], queryFn: () => api<Order[]>("/orders"), enabled: signedIn, refetchInterval: 15_000 });

  return (
    <View style={{ flex: 1 }}>
      <Bar title={t("order.history")} back={false} />
      {!signedIn ? (
        <Empty emoji="🔑" title={t("profile.guestHint")} action={<Btn title={t("profile.signIn")} onPress={() => router.push("/login")} />} />
      ) : q.isLoading ? (
        <Loading />
      ) : !q.data?.length ? (
        <Empty emoji="🧾" title={t("order.noOrders")} text={t("order.noOrdersHint")} action={<Btn title={t("order.toRestaurants")} onPress={() => router.navigate("/")} />} />
      ) : (
        <ScrollView refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} />} contentContainerStyle={{ paddingVertical: 6 }}>
          {q.data.map((o) => {
            const done = !ACTIVE_STATUSES.includes(o.status);
            const bad = o.status === "cancelled" || o.status === "rejected" || o.status === "failed_delivery";
            return (
              <Pressable key={o.id} onPress={() => router.push(`/order/${o.id}`)} style={{ backgroundColor: th.card, borderRadius: th.radius.card, marginHorizontal: 16, marginVertical: 5, padding: 14 }}>
                <Row style={{ justifyContent: "space-between" }}>
                  <T bold numberOfLines={1} style={{ flex: 1 }}>{o.store.name}</T>
                  <View style={{ backgroundColor: bad ? "#fdecec" : done ? "#eef0ee" : th.tint, borderRadius: 9, paddingVertical: 4, paddingHorizontal: 9 }}>
                    <T bold size={12} style={{ color: bad ? th.danger : done ? th.muted : th.primaryDark }}>{statusTitle(t, o)}</T>
                  </View>
                </Row>
                <T muted size={13} style={{ marginTop: 4 }}>
                  №{o.number} · {new Date(o.createdAt).toLocaleString(locale === "uz" ? "uz-Latn" : locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} · {money(o.total, o.currency)}
                </T>
                <T size={14} numberOfLines={2} style={{ marginTop: 6 }}>{o.items.map((i) => tr(i.name)).join(", ")}</T>
                {done ? (
                  <View style={{ flexDirection: "row", marginTop: 10 }}>
                    <Btn kind="secondary" title={`🔁 ${t("order.repeat")}`} onPress={() => repeatOrder(o)} style={{ paddingVertical: 8 }} />
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}
