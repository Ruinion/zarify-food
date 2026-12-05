import { router } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LOCALE_NAMES, LOCALES, THEMES, type ThemeName } from "@zarify/shared";
import { useT } from "../../lib/i18n";
import { useAuth, useSettings } from "../../lib/state";
import { Btn, Card, Li, PatternBg, Row, Sheet, T } from "../../ui/kit";
import { useTheme } from "../../ui/theme";

export default function Profile() {
  const th = useTheme();
  const { t, start } = useT();
  const insets = useSafeAreaInsets();
  const { user, token, signOut } = useAuth();
  const { locale, setLocale, theme, setTheme } = useSettings();
  const [sheet, setSheet] = useState<"lang" | "theme" | null>(null);

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 30 }}>
        <View style={{ padding: 16, paddingTop: insets.top + 12, paddingBottom: 22, borderBottomLeftRadius: 26, borderBottomRightRadius: 26, overflow: "hidden" }}>
          <PatternBg />
          <Row>
            <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: "rgba(255,255,255,.18)", alignItems: "center", justifyContent: "center" }}>
              <Text style={{ fontSize: 24 }}>{token ? "👤" : "🔑"}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: "#fff", fontSize: 20, fontWeight: "700", textAlign: start }}>{token ? user?.name || user?.phone : t("profile.guest")}</Text>
              <Text style={{ color: "rgba(255,255,255,.8)", fontSize: 14, textAlign: start }}>{token ? user?.phone : t("profile.guestHint")}</Text>
            </View>
          </Row>
          {!token ? <Btn title={t("profile.signIn")} kind="outline" style={{ marginTop: 14, borderWidth: 0 }} onPress={() => router.push("/login")} /> : null}
        </View>

        <Card style={{ marginTop: 12 }}>
          <Li icon="🧾" title={t("profile.orders")} onPress={() => router.navigate("/orders")} />
          <Li icon="📍" title={t("profile.addresses")} onPress={() => router.push("/address")} />
          <Li icon="💵" title={t("profile.payment")} sub={t("profile.paymentValue")} last />
        </Card>
        <Card>
          <Li icon="🌐" title={t("profile.language")} sub={LOCALE_NAMES[locale]} onPress={() => setSheet("lang")} />
          <Li icon="🎨" title={t("profile.theme")} sub={t(`profile.themes.${theme}`)} onPress={() => setSheet("theme")} last />
        </Card>
        {token ? <Btn kind="danger" title={t("profile.logout")} style={{ marginHorizontal: 16, marginTop: 6 }} onPress={() => void signOut()} /> : null}
      </ScrollView>

      <Sheet visible={sheet === "lang"} onClose={() => setSheet(null)}>
        <View style={{ paddingHorizontal: 18, paddingBottom: 12 }}>
          <T bold size={22}>{t("profile.language")}</T>
          {LOCALES.map((l, i) => (
            <Li key={l} title={LOCALE_NAMES[l]} last={i === LOCALES.length - 1} right={locale === l ? <T bold style={{ color: th.primary }}>✓</T> : <View />} onPress={() => { setLocale(l); setSheet(null); }} />
          ))}
        </View>
      </Sheet>
      <Sheet visible={sheet === "theme"} onClose={() => setSheet(null)}>
        <View style={{ paddingHorizontal: 18, paddingBottom: 16, gap: 12 }}>
          <T bold size={22}>{t("profile.theme")}</T>
          <Row gap={10}>
            {(Object.keys(THEMES) as ThemeName[]).map((k) => (
              <Pressable key={k} onPress={() => setTheme(k)} style={{ flex: 1, borderRadius: 16, overflow: "hidden", borderWidth: 2, borderColor: theme === k ? th.text : th.line, backgroundColor: "#fff" }}>
                <View style={{ height: 64, backgroundColor: THEMES[k].primary }} />
                <T bold size={13} style={{ padding: 8 }}>{t(`profile.themes.${k}`)}</T>
              </Pressable>
            ))}
          </Row>
        </View>
      </Sheet>
    </View>
  );
}
