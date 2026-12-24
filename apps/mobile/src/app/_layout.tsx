import { QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useMemo, useState } from "react";
import { Platform, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { i18next, useT } from "../lib/i18n";
import { KitProvider, Loading, useTheme } from "@zarify/app-kit";
import { useLiveUpdates } from "../lib/live";
import "../lib/background-location"; // registers the courier location task at startup
import { usePushNotifications } from "../lib/push";
import { queryClient } from "../lib/query";
import { useAuth, useSettings } from "../lib/state";

/**
 * Farsi is right-to-left. Instead of I18nManager.forceRTL (which needs an app restart), the whole
 * tree gets `direction: rtl`; layouts use start/end so they mirror at once on iOS, Android and web.
 */
function Root() {
  const { rtl, locale } = useT();
  const th = useTheme();
  // Route only once the token is checked and saved settings (language, customer mode) are loaded.
  const authReady = useAuth((s) => s.ready);
  const [hydrated, setHydrated] = useState(() => useSettings.persist.hasHydrated());
  useEffect(() => (hydrated ? undefined : useSettings.persist.onFinishHydration(() => setHydrated(true))), [hydrated]);
  const ready = authReady && hydrated;
  useLiveUpdates();
  usePushNotifications();

  useEffect(() => {
    void useAuth.getState().init();
  }, []);
  useEffect(() => {
    if (Platform.OS === "web" && typeof document !== "undefined") {
      document.documentElement.dir = rtl ? "rtl" : "ltr";
      document.documentElement.lang = locale;
    }
  }, [rtl, locale]);

  return (
    <View style={{ flex: 1, backgroundColor: Platform.OS === "web" ? "#d9dcd8" : th.background }}>
      {/* react-native-web mirrors start/end by `dir`, the phones by the style. */}
      <View {...(Platform.OS === "web" ? { dir: rtl ? "rtl" : "ltr" } : null)} style={{ flex: 1, width: "100%", maxWidth: 480, alignSelf: "center", backgroundColor: th.background, direction: rtl ? "rtl" : "ltr" }}>
        <StatusBar style="dark" />
        {ready ? (
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: th.background } }}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="login" options={{ presentation: "modal" }} />
            <Stack.Screen name="courier" />
            <Stack.Screen name="partner" />
          </Stack>
        ) : (
          <Loading />
        )}
      </View>
    </View>
  );
}

export default function Layout() {
  const theme = useSettings((st) => st.theme);
  const locale = useSettings((st) => st.locale);
  const labels = useMemo(() => {
    const t = (key: "common.close" | "common.back" | "common.retry" | "common.error" | "cart.clear") => i18next.t(key, { lng: locale });
    return { close: t("common.close"), back: t("common.back"), retry: t("common.retry"), error: t("common.error"), clear: t("cart.clear") };
  }, [locale]);
  return (
    <KitProvider theme={theme} locale={locale} labels={labels}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <Root />
        </QueryClientProvider>
      </SafeAreaProvider>
    </KitProvider>
  );
}
