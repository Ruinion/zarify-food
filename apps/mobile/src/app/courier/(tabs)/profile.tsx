import { Btn, Card, Icon, Li, Loading, PatternBg, Row } from "@zarify/app-kit";
import { LOCALE_NAMES } from "@zarify/shared";
import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useCourierMe } from "../../../lib/courier";
import { useT } from "../../../lib/i18n";
import { SupportBadge } from "../../../ui/chat";
import { useAuth, useSettings } from "../../../lib/state";
import { AccountCard, LanguageSheet, ThemeSheet } from "../../../ui/settings";

export default function CourierProfile() {
  const { t, tr, start } = useT();
  const insets = useSafeAreaInsets();
  const me = useCourierMe().data;
  const signOut = useAuth((s) => s.signOut);
  const { locale, theme, setCustomerMode } = useSettings();
  const [sheet, setSheet] = useState<"lang" | "theme" | null>(null);
  if (!me) return <Loading />;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 30 }}>
        <View style={{ padding: 16, paddingTop: insets.top + 12, paddingBottom: 22, borderBottomLeftRadius: 26, borderBottomRightRadius: 26, overflow: "hidden" }}>
          <PatternBg />
          <Row>
            <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: "rgba(255,255,255,.18)", alignItems: "center", justifyContent: "center" }}>
              <Icon name="moped" size={26} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: "#fff", fontSize: 20, fontWeight: "700", textAlign: start }}>{me.user.name || me.user.phone}</Text>
              <Text style={{ color: "rgba(255,255,255,.8)", fontSize: 14, textAlign: start }}>{me.user.phone}</Text>
            </View>
          </Row>
        </View>
        <Card style={{ marginTop: 12 }}>
          <Li icon="identification-card" title={t("courier.profile.kind")} sub={me.storeName ? t("courier.profile.kindStore", { name: me.storeName }) : t("courier.profile.kindPlatform")} />
          <Li icon="moped" title={t("courier.profile.vehicle")} sub={me.vehicle ? (["foot", "bike", "scooter", "car"].includes(me.vehicle) ? t(`courier.vehicles.${me.vehicle}`) : me.vehicle) : "—"} last={!me.zone && !me.documents} />
          {me.zone ? <Li icon="map-trifold" title={t("courier.profile.zone")} sub={`${tr(me.zone.name)} · ${t("courier.profile.zoneHint")}`} last={!me.documents} /> : null}
          {me.documents ? (
            <Li
              icon="identification-card"
              title={t("courier.docs.title")}
              sub={me.documents.rejected.length ? t("courier.docs.someRejected") : me.documents.missing.length ? t("courier.docs.someMissing") : t("courier.docs.allApproved")}
              onPress={() => router.push("/courier/documents")}
              last
            />
          ) : null}
        </Card>
        <Card>
          <Li icon="globe" title={t("courier.profile.language")} sub={LOCALE_NAMES[locale]} onPress={() => setSheet("lang")} />
          <Li icon="palette" title={t("courier.profile.theme")} sub={t(`courier.profile.themes.${theme}`)} onPress={() => setSheet("theme")} last />
        </Card>
        <Card>
          <Li icon="lifebuoy" title={t("support.entry")} right={<SupportBadge />} onPress={() => router.push("/support")} last />
        </Card>
        <Card>
          <Li icon="fork-knife" title={t("courier.profile.orderFood")} onPress={() => { setCustomerMode(true); router.replace("/"); }} last />
        </Card>
        <AccountCard />
        <Btn kind="danger" title={t("courier.profile.logout")} style={{ marginHorizontal: 16, marginTop: 6 }} onPress={() => void signOut().then(() => router.replace("/"))} />
      </ScrollView>
      <LanguageSheet visible={sheet === "lang"} onClose={() => setSheet(null)} />
      <ThemeSheet visible={sheet === "theme"} onClose={() => setSheet(null)} />
    </View>
  );
}
