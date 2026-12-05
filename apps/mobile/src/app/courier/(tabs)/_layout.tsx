import { useTheme } from "@zarify/app-kit";
import { Tabs } from "expo-router";
import { Text } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useCourierMe } from "../../../lib/courier";
import { useT } from "../../../lib/i18n";

const icon = (e: string) =>
  function TabIcon({ focused }: { focused: boolean }) {
    return <Text style={{ fontSize: 20, lineHeight: 24, opacity: focused ? 1 : 0.55 }}>{e}</Text>;
  };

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
        tabBarStyle: { borderTopColor: th.line, height: 64 + insets.bottom, paddingTop: 4, paddingBottom: insets.bottom + 6 },
        sceneStyle: { backgroundColor: th.background },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t("courier.tabs.work"), tabBarIcon: icon("🛵"), tabBarBadge: me?.activeOrder ? 1 : undefined }} />
      <Tabs.Screen name="cash" options={{ title: t("courier.tabs.cash"), tabBarIcon: icon("💵"), tabBarBadge: me?.cashToHandIn ? "!" : undefined }} />
      <Tabs.Screen name="earnings" options={{ title: t("courier.tabs.earnings"), tabBarIcon: icon("📈") }} />
      <Tabs.Screen name="profile" options={{ title: t("courier.tabs.profile"), tabBarIcon: icon("👤") }} />
    </Tabs>
  );
}
