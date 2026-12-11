import { useEffect } from "react";
import { api } from "./api";
import { useAuth, useSettings } from "./state";

/**
 * Web: no push notifications (see push.native.ts for phones); only keeps the server's copy of the
 * user's language current.
 */
export function usePushNotifications() {
  const user = useAuth((s) => s.user);
  const locale = useSettings((s) => s.locale);
  useEffect(() => {
    if (!user || user.locale === locale) return;
    api("/me", { method: "PATCH", body: { locale } })
      .then(() => useAuth.getState().setUser({ ...user, locale }))
      .catch(() => undefined);
  }, [user, locale]);
}
