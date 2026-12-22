import { api } from "@zarify/app-kit";
import * as Location from "expo-location";
import { Redirect, Stack } from "expo-router";
import { useEffect } from "react";
import { startBackgroundLocation, stopBackgroundLocation } from "../../lib/background-location";
import { useCourierMe, useLocationState } from "../../lib/courier";
import { useT } from "../../lib/i18n";
import { useAuth } from "../../lib/state";

/**
 * While online, send the courier's position about every 30 s or 50 m, so nearby orders come first and
 * customers see the courier coming. It goes on in the background through a location service with a
 * notification (Android: with "while using the app" access; iOS: with "always" access), otherwise only
 * while the app is open.
 */
function useShareLocation(online: boolean) {
  const { t } = useT();
  const title = t("courier.location.notifTitle");
  const body = t("courier.location.notifBody");
  useEffect(() => {
    if (!online) {
      void stopBackgroundLocation();
      return;
    }
    let sub: Location.LocationSubscription | null = null;
    let cancelled = false;
    void (async () => {
      try {
        const perm = await Location.requestForegroundPermissionsAsync();
        useLocationState.setState({ denied: perm.status !== "granted", foregroundOnly: false });
        if (perm.status !== "granted" || cancelled) return;
        if (await startBackgroundLocation({ title, body })) return;
        useLocationState.setState({ foregroundOnly: true });
        if (cancelled) return;
        sub = await Location.watchPositionAsync({ accuracy: Location.Accuracy.Balanced, timeInterval: 30_000, distanceInterval: 50 }, (p) => {
          void api("/courier/location", { body: { lat: p.coords.latitude, lng: p.coords.longitude } }).catch(() => undefined);
        });
        if (cancelled) sub.remove();
      } catch {
        useLocationState.setState({ denied: true });
      }
    })();
    return () => {
      cancelled = true;
      sub?.remove();
    };
  }, [online, title, body]);
}

export default function CourierLayout() {
  const user = useAuth((s) => s.user);
  const token = useAuth((s) => s.token);
  const me = useCourierMe();
  useShareLocation(!!me.data?.online);

  if (!token) return <Redirect href="/login" />;
  if (user && user.role !== "courier") return <Redirect href="/" />;
  return <Stack screenOptions={{ headerShown: false }} />;
}
