import { tabIcon, useTheme } from "@zarify/app-kit";
import { Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useT } from "../../../lib/i18n";
import { usePartnerStores, usePartnerSummary } from "../../../lib/partner";

export default function PartnerTabs() {
  const th = useTheme();
  const { t } = useT();
  const insets = useSafeAreaInsets();
  const { store } = usePartnerStores();
  const counts = usePartnerSummary(store?.id).data?.counts;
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
      <Tabs.Screen name="index" options={{ title: t("partner.tabs.orders"), tabBarIcon: tabIcon("receipt"), tabBarBadge: counts?.new || undefined }} />
      <Tabs.Screen name="menu" options={{ title: t("partner.tabs.menu"), tabBarIcon: tabIcon("prohibit") }} />
      {/* Only venues that deliver with their own couriers manage couriers. */}
      <Tabs.Screen name="couriers" options={{ title: t("partner.tabs.couriers"), tabBarIcon: tabIcon("moped"), href: store?.deliveryMode === "own" ? undefined : null }} />
      <Tabs.Screen name="profile" options={{ title: t("partner.tabs.profile"), tabBarIcon: tabIcon("storefront") }} />
    </Tabs>
  );
}
