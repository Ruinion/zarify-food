import { api, ApiError, Btn, Card, Hint, Icon, Li, Row, Sheet, T, useTheme } from "@zarify/app-kit";
import { LOCALE_NAMES, LOCALES, THEMES, type ThemeName } from "@zarify/shared";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Linking, Pressable, ScrollView, View } from "react-native";
import { type City, WEB_URL } from "../lib/api";
import { errorText, useT } from "../lib/i18n";
import { ConfirmSheet } from "./confirm";
import { setPushToken, useAuth, useSettings } from "../lib/state";

/** Language picker, shared by every role's profile. */
export function LanguageSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const th = useTheme();
  const { t } = useT();
  const { locale, setLocale } = useSettings();
  return (
    <Sheet visible={visible} onClose={onClose}>
      <View style={{ paddingHorizontal: 18, paddingBottom: 12 }}>
        <T bold size={22}>{t("profile.language")}</T>
        {LOCALES.map((l, i) => (
          <Li key={l} title={LOCALE_NAMES[l]} last={i === LOCALES.length - 1} right={locale === l ? <Icon name="check" size={20} color={th.primary} /> : <View />} onPress={() => { setLocale(l); onClose(); }} />
        ))}
      </View>
    </Sheet>
  );
}

/** City picker: where to order food, or to deliver. */
export function CitySheet({ visible, cities, value, onPick, onClose }: { visible: boolean; cities: City[]; value?: string; onPick: (c: City) => void; onClose: () => void }) {
  const th = useTheme();
  const { t, tr } = useT();
  return (
    <Sheet visible={visible} onClose={onClose}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 12 }}>
        <T bold size={22}>{t("address.chooseCity")}</T>
        {cities.map((c, i) => (
          <Li key={c.id} title={tr(c.name)} last={i === cities.length - 1} right={value === c.id ? <Icon name="check" size={20} color={th.primary} /> : <View />} onPress={() => { onPick(c); onClose(); }} />
        ))}
      </ScrollView>
    </Sheet>
  );
}

/** Colour theme picker, shared by every role's profile. */
export function ThemeSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const th = useTheme();
  const { t } = useT();
  const { theme, setTheme } = useSettings();
  return (
    <Sheet visible={visible} onClose={onClose}>
      <View style={{ paddingHorizontal: 18, paddingBottom: 16, gap: 12 }}>
        <T bold size={22}>{t("profile.theme")}</T>
        <Row gap={10}>
          {(Object.keys(THEMES) as ThemeName[]).map((k) => (
            <Pressable key={k} accessibilityRole="radio" aria-checked={theme === k} onPress={() => setTheme(k)} style={{ flex: 1, borderRadius: 16, overflow: "hidden", borderWidth: 2, borderColor: theme === k ? th.text : th.line, backgroundColor: "#fff" }}>
              <View style={{ height: 64, backgroundColor: THEMES[k].primary }} />
              <Row gap={4} style={{ padding: 8, minHeight: 36 }}>
                <T bold size={13} style={{ flex: 1 }}>{t(`profile.themes.${k}`)}</T>
                {theme === k ? <Icon name="check" size={16} color={THEMES[k].primary} /> : null}
              </Row>
            </Pressable>
          ))}
        </Row>
      </View>
    </Sheet>
  );
}

/** "Sign out" under every role's profile; asks first, as signing in again takes a code. */
export function LogoutBtn({ onDone }: { onDone?: () => void }) {
  const { t } = useT();
  const signOut = useAuth((s) => s.signOut);
  const [open, setOpen] = useState(false);
  return (
    <>
      <Btn kind="danger" icon="sign-out" title={t("profile.logout")} style={{ marginHorizontal: 16, marginTop: 6 }} onPress={() => setOpen(true)} />
      <ConfirmSheet
        visible={open} title={t("profile.logoutTitle")} text={t("profile.logoutText")} confirm={t("profile.logout")} danger
        onConfirm={() => { setOpen(false); void signOut().then(onDone); }} onClose={() => setOpen(false)}
      />
    </>
  );
}

/**
 * The privacy policy and account deletion, in every role's profile: Google Play and the App Store require
 * both inside the app. Deleting asks once more, then signs out (the server refuses while an order runs,
 * a courier holds cash or the person owns a venue, and says why).
 */
export function AccountCard() {
  const th = useTheme();
  const { t } = useT();
  const token = useAuth((s) => s.token);
  const signOut = useAuth((s) => s.signOut);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function remove() {
    setBusy(true);
    setErr(null);
    try {
      await api("/me", { method: "DELETE" });
      setOpen(false);
      setPushToken(null); // already gone with the account
      await signOut();
      router.replace("/");
      Alert.alert(t("profile.deleted"));
    } catch (e) {
      setErr(errorText(t, e instanceof ApiError ? e.code : undefined));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Card list>
        <Li icon="lock" title={t("profile.privacy")} onPress={() => void Linking.openURL(`${WEB_URL}/privacy`)} last={!token} />
        {token ? <Li icon="trash" iconColor={th.danger} title={t("profile.deleteAccount")} onPress={() => { setErr(null); setOpen(true); }} last /> : null}
      </Card>
      <Sheet visible={open} onClose={() => setOpen(false)}>
        <View style={{ paddingHorizontal: 18, paddingBottom: 16, gap: 12 }}>
          <T bold size={22}>{t("profile.deleteTitle")}</T>
          <T style={{ lineHeight: 21 }}>{t("profile.deleteText")}</T>
          {err ? <Hint icon="warning-circle" tone="warn">{err}</Hint> : null}
          <Btn kind="danger" title={t("profile.deleteConfirm")} loading={busy} onPress={() => void remove()} />
          <Btn kind="secondary" title={t("common.cancel")} disabled={busy} onPress={() => setOpen(false)} />
        </View>
      </Sheet>
    </>
  );
}
