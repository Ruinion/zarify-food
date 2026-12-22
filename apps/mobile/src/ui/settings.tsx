import { Icon, Li, Row, Sheet, T, useTheme } from "@zarify/app-kit";
import { LOCALE_NAMES, LOCALES, THEMES, type ThemeName } from "@zarify/shared";
import { Pressable, ScrollView, View } from "react-native";
import type { City } from "../lib/api";
import { useT } from "../lib/i18n";
import { useSettings } from "../lib/state";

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
            <Pressable key={k} onPress={() => setTheme(k)} style={{ flex: 1, borderRadius: 16, overflow: "hidden", borderWidth: 2, borderColor: theme === k ? th.text : th.line, backgroundColor: "#fff" }}>
              <View style={{ height: 64, backgroundColor: THEMES[k].primary }} />
              <T bold size={13} style={{ padding: 8 }}>{t(`profile.themes.${k}`)}</T>
            </Pressable>
          ))}
        </Row>
      </View>
    </Sheet>
  );
}
