import { useQuery } from "@tanstack/react-query";
import { Tabs } from "expo-router";
import { Text } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ACTIVE_STATUSES } from "@zarify/shared";
import { api, type Order } from "../../lib/api";
import { useT } from "../../lib/i18n";
import { cartCount, useAuth, useCart } from "../../lib/state";
import { useTheme } from "@zarify/app-kit";

const icon = (e: string) =>
  function TabIcon({ focused }: { focused: boolean }) {
    return <Text style={{ fontSize: 20, lineHeight: 24, opacity: focused ? 1 : 0.55 }}>{e}</Text>;
  };

export default function TabsLayout() {
  const th = useTheme();
  const { t } = useT();
  const insets = useSafeAreaInsets();
  const n = cartCount(useCart((s) => s.items));
  const signedIn = !!useAuth((s) => s.token);
  const orders = useQuery({ queryKey: ["orders"], queryFn: () => api<Order[]>("/orders"), enabled: signedIn });
  const active = orders.data?.filter((o) => ACTIVE_STATUSES.includes(o.status)).length ?? 0;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: th.primary,
        tabBarInactiveTintColor: th.muted,
        tabBarLabelStyle: { fontSize: 11, fontWeight: "600" },
        tabBarStyle: { borderTopColor: th.line, height: 64 + insets.bottom, paddingTop: 4, paddingBottom: insets.bottom + 6 },
        sceneStyle: { backgroundColor: th.background },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t("tabs.home"), tabBarIcon: icon("🏠") }} />
      <Tabs.Screen name="search" options={{ title: t("tabs.search"), tabBarIcon: icon("🔍") }} />
      <Tabs.Screen name="cart" options={{ title: t("tabs.cart"), tabBarIcon: icon("🛒"), tabBarBadge: n || undefined }} />
      <Tabs.Screen name="orders" options={{ title: t("tabs.orders"), tabBarIcon: icon("🧾"), tabBarBadge: active || undefined }} />
      <Tabs.Screen name="profile" options={{ title: t("tabs.profile"), tabBarIcon: icon("👤") }} />
    </Tabs>
  );
}
