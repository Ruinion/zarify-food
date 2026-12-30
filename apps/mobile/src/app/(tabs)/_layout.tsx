import { useQuery } from "@tanstack/react-query";
import { Redirect, Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ACTIVE_STATUSES } from "@zarify/shared";
import { api, type Order } from "../../lib/api";
import { useT } from "../../lib/i18n";
import { cartCount, homeFor, useAuth, useCart, useSettings } from "../../lib/state";
import { tabIcon, useTheme } from "@zarify/app-kit";

export default function TabsLayout() {
  const th = useTheme();
  const { t } = useT();
  const insets = useSafeAreaInsets();
  const n = cartCount(useCart((s) => s.items));
  const signedIn = !!useAuth((s) => s.token);
  const orders = useQuery({ queryKey: ["orders"], queryFn: () => api<Order[]>("/orders"), enabled: signedIn });
  const home = homeFor(useAuth((s) => s.user), useSettings((s) => s.customerMode));
  const active = orders.data?.filter((o) => ACTIVE_STATUSES.includes(o.status)).length ?? 0;

  // Couriers start in their own section unless they chose to order food.
  if (home !== "/") return <Redirect href={home} />;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: th.primary,
        tabBarInactiveTintColor: th.muted,
        tabBarLabelStyle: { fontSize: 11, fontWeight: "600" },
        tabBarBadgeStyle: { backgroundColor: th.danger, color: "#fff", fontWeight: "700" },
        tabBarStyle: { borderTopColor: th.line, height: 64 + insets.bottom, paddingTop: 4, paddingBottom: insets.bottom + 6 },
        sceneStyle: { backgroundColor: th.background },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t("tabs.home"), tabBarIcon: tabIcon("house") }} />
      <Tabs.Screen name="search" options={{ title: t("tabs.search"), tabBarIcon: tabIcon("magnifying-glass") }} />
      <Tabs.Screen name="cart" options={{ title: t("tabs.cart"), tabBarIcon: tabIcon("shopping-cart"), tabBarBadge: n || undefined }} />
      <Tabs.Screen name="orders" options={{ title: t("tabs.orders"), tabBarIcon: tabIcon("receipt"), tabBarBadge: active || undefined }} />
      <Tabs.Screen name="profile" options={{ title: t("tabs.profile"), tabBarIcon: tabIcon("user") }} />
    </Tabs>
  );
}
