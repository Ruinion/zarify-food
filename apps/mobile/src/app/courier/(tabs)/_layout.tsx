import { tabIcon, useTheme } from "@zarify/app-kit";
import { Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useCourierMe } from "../../../lib/courier";
import { useT } from "../../../lib/i18n";

export default function CourierTabs() {
  const th = useTheme();
  const { t } = useT();
  const insets = useSafeAreaInsets();
  const me = useCourierMe().data;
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
      <Tabs.Screen name="index" options={{ title: t("courier.tabs.work"), tabBarIcon: tabIcon("moped"), tabBarBadge: me?.activeOrders.length || undefined }} />
      <Tabs.Screen name="cash" options={{ title: t("courier.tabs.cash"), tabBarIcon: tabIcon("money"), tabBarBadge: me?.cashToHandIn ? "!" : undefined }} />
      <Tabs.Screen name="earnings" options={{ title: t("courier.tabs.earnings"), tabBarIcon: tabIcon("chart-line-up") }} />
      <Tabs.Screen name="profile" options={{ title: t("courier.tabs.profile"), tabBarIcon: tabIcon("user") }} />
    </Tabs>
  );
}
