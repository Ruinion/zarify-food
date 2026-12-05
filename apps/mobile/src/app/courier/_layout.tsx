import { api } from "@zarify/app-kit";
import * as Location from "expo-location";
import { Redirect, Stack } from "expo-router";
import { useEffect } from "react";
import { useCourierMe, useLocationState } from "../../lib/courier";
import { useAuth } from "../../lib/state";

/** While online, send the courier's position about every 30 s or 50 m, so nearby orders come first. */
function useShareLocation(online: boolean) {
  useEffect(() => {
    if (!online) return;
    let sub: Location.LocationSubscription | null = null;
    let cancelled = false;
    void (async () => {
      try {
        const perm = await Location.requestForegroundPermissionsAsync();
        useLocationState.setState({ denied: perm.status !== "granted" });
        if (perm.status !== "granted" || cancelled) return;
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
  }, [online]);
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
