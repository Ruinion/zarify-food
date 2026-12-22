import { Card, Icon, Li, LoadError, Loading, Row } from "@zarify/app-kit";
import { LOCALE_NAMES } from "@zarify/shared";
import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { useCourierMe } from "../../../lib/courier";
import { useT } from "../../../lib/i18n";
import { SupportBadge } from "../../../ui/chat";
import { useSettings } from "../../../lib/state";
import { Hero } from "../../../ui/hero";
import { AccountCard, LanguageSheet, LogoutBtn, ThemeSheet } from "../../../ui/settings";

export default function CourierProfile() {
  const { t, tr, start } = useT();
  const meQ = useCourierMe();
  const me = meQ.data;
  const { locale, theme, setCustomerMode } = useSettings();
  const [sheet, setSheet] = useState<"lang" | "theme" | null>(null);
  if (!me) return meQ.isError ? <LoadError busy={meQ.isFetching} onRetry={() => void meQ.refetch()} /> : <Loading />;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 30 }}>
        <Hero>
          <Row>
            <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: "rgba(255,255,255,.18)", alignItems: "center", justifyContent: "center" }}>
              <Icon name="moped" size={26} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: "#fff", fontSize: 20, fontWeight: "700", textAlign: start }}>{me.user.name || me.user.phone}</Text>
              <Text style={{ color: "rgba(255,255,255,.88)", fontSize: 14, textAlign: start, writingDirection: "ltr" }}>{me.user.phone}</Text>
            </View>
          </Row>
        </Hero>
        <Card list style={{ marginTop: 12 }}>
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
        <Card list>
          <Li icon="globe" title={t("courier.profile.language")} sub={LOCALE_NAMES[locale]} onPress={() => setSheet("lang")} />
          <Li icon="palette" title={t("courier.profile.theme")} sub={t(`courier.profile.themes.${theme}`)} onPress={() => setSheet("theme")} last />
        </Card>
        <Card list>
          <Li icon="lifebuoy" title={t("support.entry")} badge={<SupportBadge />} onPress={() => router.push("/support")} last />
        </Card>
        <Card list>
          <Li icon="fork-knife" title={t("courier.profile.orderFood")} onPress={() => { setCustomerMode(true); router.replace("/"); }} last />
        </Card>
        <AccountCard />
        <LogoutBtn onDone={() => router.replace("/")} />
      </ScrollView>
      <LanguageSheet visible={sheet === "lang"} onClose={() => setSheet(null)} />
      <ThemeSheet visible={sheet === "theme"} onClose={() => setSheet(null)} />
    </View>
  );
}
