import { router } from "expo-router";
import { useState } from "react";
import { Linking, ScrollView, Text, View } from "react-native";
import { LOCALE_NAMES } from "@zarify/shared";
import { WEB_URL } from "../../lib/api";
import { useT } from "../../lib/i18n";
import { SupportBadge } from "../../ui/chat";
import { Hero } from "../../ui/hero";
import { useAuth, useSettings } from "../../lib/state";
import { AccountCard, LanguageSheet, LogoutBtn, ThemeSheet } from "../../ui/settings";
import { StaffInvites } from "../../ui/staff-invites";
import { Btn, Card, Icon, Li, Row } from "@zarify/app-kit";

export default function Profile() {
  const { t, start } = useT();
  const { user, token } = useAuth();
  const { locale, theme, setCustomerMode } = useSettings();
  const [sheet, setSheet] = useState<"lang" | "theme" | null>(null);

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 30 }}>
        <Hero>
          <Row>
            <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: "rgba(255,255,255,.18)", alignItems: "center", justifyContent: "center" }}>
              <Icon name={token ? "user" : "key"} size={26} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: "#fff", fontSize: 20, fontWeight: "700", textAlign: start }}>{token ? user?.name || user?.phone : t("profile.guest")}</Text>
              <Text style={{ color: "rgba(255,255,255,.88)", fontSize: 14, textAlign: start, writingDirection: token ? "ltr" : undefined }}>{token ? user?.phone : t("profile.guestHint")}</Text>
            </View>
          </Row>
          {!token ? <Btn title={t("profile.signIn")} kind="outline" style={{ marginTop: 14, borderWidth: 0 }} onPress={() => router.push("/login")} /> : null}
        </Hero>

        <StaffInvites />
        <Card list style={{ marginTop: 12 }}>
          <Li icon="receipt" title={t("profile.orders")} onPress={() => router.navigate("/orders")} />
          <Li icon="heart" title={t("favorites.title")} onPress={() => router.push(token ? "/favorites" : "/login")} />
          <Li icon="map-pin" title={t("profile.addresses")} onPress={() => router.push("/address")} />
          <Li icon="money" title={t("profile.payment")} sub={t("profile.paymentValue")} last />
        </Card>
        <Card list>
          <Li icon="globe" title={t("profile.language")} sub={LOCALE_NAMES[locale]} onPress={() => setSheet("lang")} />
          <Li icon="palette" title={t("profile.theme")} sub={t(`profile.themes.${theme}`)} onPress={() => setSheet("theme")} last />
        </Card>
        <Card list>
          <Li icon="lifebuoy" title={t("support.entry")} badge={<SupportBadge />} onPress={() => router.push("/support")} last />
        </Card>
        {!user || user.role === "customer" ? (
          <Card list>
            <Li icon="moped" title={t("apply.entry")} sub={t("apply.entrySub")} onPress={() => router.push(user ? "/courier-apply" : "/login")} />
            <Li icon="storefront" title={t("venue.entry")} sub={t("venue.entrySub")} onPress={() => void Linking.openURL(`${WEB_URL}/join`)} last />
          </Card>
        ) : null}
        {user?.role === "courier" || user?.role === "store_staff" ? (
          <Card list>
            <Li
              icon={user.role === "courier" ? "moped" : "storefront"}
              title={t(user.role === "courier" ? "profile.courierMode" : "profile.partnerMode")}
              onPress={() => { setCustomerMode(false); router.replace(user.role === "courier" ? "/courier" : "/partner"); }}
              last
            />
          </Card>
        ) : null}
        <AccountCard />
        {token ? <LogoutBtn /> : null}
      </ScrollView>

      <LanguageSheet visible={sheet === "lang"} onClose={() => setSheet(null)} />
      <ThemeSheet visible={sheet === "theme"} onClose={() => setSheet(null)} />
    </View>
  );
}
