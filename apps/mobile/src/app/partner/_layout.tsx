import { IconText, useNum, useTheme } from "@zarify/app-kit";
import { createAudioPlayer, setAudioModeAsync } from "expo-audio";
import { Redirect, Stack } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Platform, Vibration, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useT } from "../../lib/i18n";
import { usePartnerStores, usePartnerSummary } from "../../lib/partner";
import { useAuth } from "../../lib/state";

// One player for the whole partner section; the chime plays even with the phone on silent (iOS).
let chime: ReturnType<typeof createAudioPlayer> | null = null;
function playChime() {
  try {
    if (!chime) {
      void setAudioModeAsync({ playsInSilentMode: true }).catch(() => undefined);
      chime = createAudioPlayer(require("../../../assets/sounds/new-order.wav"));
    }
    void chime.seekTo(0);
    chime.play();
  } catch {
    // No audio (e.g. a browser that blocks sound before the first tap): the banner and vibration remain.
  }
}

/** Play a chime, vibrate and show a banner when the number of new orders goes up. */
function NewOrderAlert({ storeId }: { storeId: string }) {
  const th = useTheme();
  const num = useNum();
  const { t } = useT();
  const insets = useSafeAreaInsets();
  const count = usePartnerSummary(storeId).data?.counts.new;
  const last = useRef<number | null>(null);
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (count == null) return;
    if (last.current != null && count > last.current) {
      if (Platform.OS !== "web") Vibration.vibrate([0, 400, 200, 400]);
      playChime();
      setShow(true);
      const id = setTimeout(() => setShow(false), 6000);
      last.current = count;
      return () => clearTimeout(id);
    }
    last.current = count;
  }, [count]);
  useEffect(() => {
    last.current = null;
  }, [storeId]);
  if (!show) return null;
  return (
    <View pointerEvents="none" style={{ position: "absolute", top: insets.top + 8, start: 16, end: 16, backgroundColor: th.accent, borderRadius: 16, padding: 14, shadowColor: "#000", shadowOpacity: 0.2, shadowRadius: 12, elevation: 6 }}>
      <IconText icon="bell" bold size={17} color={th.onAccent} style={{ justifyContent: "center" }}>{t("partner.orders.tabs.new")} · {num(count ?? 0)}</IconText>
    </View>
  );
}

export default function PartnerLayout() {
  const token = useAuth((s) => s.token);
  const user = useAuth((s) => s.user);
  const { store } = usePartnerStores();
  if (!token) return <Redirect href="/login" />;
  if (user && user.role !== "store_staff") return <Redirect href="/" />;
  return (
    <View style={{ flex: 1 }}>
      <Stack screenOptions={{ headerShown: false }} />
      {store ? <NewOrderAlert storeId={store.id} /> : null}
    </View>
  );
}
