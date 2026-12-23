import { api } from "./api";
import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { router } from "expo-router";
import { useEffect } from "react";
import { AppState, Platform } from "react-native";
import { i18next } from "./i18n";
import { setPushToken, useAuth, useSettings } from "./state";

// Notifications that arrive while the app is open still show a banner and play a sound.
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

/** Expo's push service needs the EAS project id (set by `eas init` in app.json → extra.eas.projectId). */
function projectId(): string | undefined {
  return (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId ?? Constants.easConfig?.projectId;
}

/** Android's notification channel, named in the app's language (renaming an existing channel is allowed). */
async function ordersChannel() {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync("orders", {
    name: i18next.t("tabs.orders", { lng: useSettings.getState().locale }),
    importance: Notifications.AndroidImportance.MAX,
    sound: "default",
    vibrationPattern: [0, 250, 250, 250],
  });
}

/** Registers this phone with the server. `ask`: show the system's permission question if it was not answered yet. */
async function register(ask: boolean): Promise<string | null> {
  if (!Device.isDevice) return null;
  const id = projectId();
  if (!id) {
    console.warn("Push notifications are off: no EAS projectId in app.json");
    return null;
  }
  await ordersChannel();
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== "granted" && ask) status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== "granted") return null;
  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId: id });
  await api("/me/push-token", { body: { token, platform: Platform.OS } });
  return token;
}

/**
 * While signed in: registers this phone for push notifications (again when the app comes back to the front, until it
 * works: the network may have failed, or notifications were allowed later in the phone's settings), keeps the server's copy of the
 * user's language current (notifications are written in it), and opens the screen a tapped
 * notification points to.
 */
export function usePushNotifications() {
  const user = useAuth((s) => s.user);
  const locale = useSettings((s) => s.locale);
  const userId = user?.id;

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    let done = false;
    let busy = false;
    const attempt = (ask: boolean) => {
      if (done || busy) return;
      busy = true;
      register(ask)
        .then((t) => {
          if (cancelled) return;
          done = t !== null;
          setPushToken(t);
        })
        .catch((e: unknown) => console.warn("push registration failed", e))
        .finally(() => {
          busy = false;
        });
    };
    attempt(true);
    const front = AppState.addEventListener("change", (s) => {
      if (s === "active") attempt(false);
    });
    return () => {
      cancelled = true;
      front.remove();
    };
  }, [userId]);

  useEffect(() => {
    void ordersChannel().catch(() => undefined);
  }, [locale]);

  useEffect(() => {
    if (!user || user.locale === locale) return;
    api("/me", { method: "PATCH", body: { locale } })
      .then(() => useAuth.getState().setUser({ ...user, locale }))
      .catch(() => undefined);
  }, [user, locale]);

  const response = Notifications.useLastNotificationResponse();
  useEffect(() => {
    const path = response?.notification.request.content.data?.path;
    if (userId && typeof path === "string" && path.startsWith("/")) router.push(path as never);
  }, [response, userId]);
}
