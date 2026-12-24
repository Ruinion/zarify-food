import { Card, Icon, Li, LoadError, Loading, Row, Sheet, SumRow, T, useMoney, useNum, useTheme } from "@zarify/app-kit";
import { type CurrencyCode, LOCALE_NAMES } from "@zarify/shared";
import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { useT } from "../../../lib/i18n";
import { usePartnerStores, usePartnerSummary } from "../../../lib/partner";
import { useAuth, useSettings } from "../../../lib/state";
import { SupportBadge } from "../../../ui/chat";
import { Hero } from "../../../ui/hero";
import { AccountCard, LanguageSheet, LogoutBtn, ThemeSheet } from "../../../ui/settings";
import { StaffInvites } from "../../../ui/staff-invites";

export default function VenueProfile() {
  const th = useTheme();
  const money = useMoney();
  const num = useNum();
  const { t, tr, start } = useT();
  const user = useAuth((x) => x.user);
  const storesQ = usePartnerStores();
  const { data: stores, store } = storesQ;
  const s = usePartnerSummary(store?.id).data;
  const { locale, theme, setCustomerMode, setPartnerStoreId } = useSettings();
  const [sheet, setSheet] = useState<"lang" | "theme" | "store" | null>(null);
  if (!store && storesQ.isLoading) return <Loading />;
  if (!store) {
    // No venue any more, or no connection: signing out must still be possible.
    return (
      <ScrollView contentContainerStyle={{ paddingBottom: 30 }}>
        <Hero><Text style={{ color: "#fff", fontSize: 22, fontWeight: "800", textAlign: start }}>{user?.name || user?.phone}</Text></Hero>
        {storesQ.isError ? <LoadError busy={storesQ.isFetching} onRetry={() => void storesQ.refetch()} /> : null}
        <StaffInvites />
        <AccountCard />
        <LogoutBtn onDone={() => router.replace("/")} />
      </ScrollView>
    );
  }
  const balances = Object.entries(s?.balance ?? {}) as [CurrencyCode, number][];

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 30 }}>
        <Hero>
          <Text style={{ color: "#fff", fontSize: 22, fontWeight: "800", textAlign: start }}>{store.name}</Text>
          <Text style={{ color: "rgba(255,255,255,.88)", textAlign: start }}>{tr(store.address)}</Text>
          <Row gap={6} style={{ marginTop: 6 }}>
            <Icon name="user" size={16} color="rgba(255,255,255,.88)" />
            <Text style={{ color: "rgba(255,255,255,.88)", fontSize: 13, textAlign: start }}>{user?.name || user?.phone}</Text>
          </Row>
        </Hero>
        <StaffInvites />
        {s ? (
          <>
            <T bold size={18} style={{ marginHorizontal: 16, marginTop: 16 }}>{t("partner.profile.today")}</T>
            <Row gap={8} style={{ paddingHorizontal: 16, marginTop: 8, flexWrap: "wrap", alignItems: "stretch" }}>
              {[
                [t("partner.profile.orders"), num(s.today.orders)],
                [t("partner.profile.revenue"), money(s.today.revenue, store.currency)],
                [t("partner.profile.avg"), money(s.today.averageCheck, store.currency)],
              ].map(([label, value]) => (
                <View key={label} style={{ flexGrow: 1, minWidth: 88, backgroundColor: th.card, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 10 }}>
                  <T muted size={12}>{label}</T>
                  <T bold size={16}>{value}</T>
                </View>
              ))}
            </Row>
            <Card style={{ marginTop: 12 }}>
              <SumRow icon="star" iconColor={th.accent} label={t("partner.profile.rating")} value={s.ratingCount ? `${num(s.rating, 1)} (${num(s.ratingCount)})` : t("common.noRatings")} />
              <T bold style={{ marginTop: 8 }}>{t("partner.profile.balance")}</T>
              {balances.length === 0 || balances.every(([, v]) => v === 0) ? <T muted>{t("partner.profile.settled")}</T> : null}
              {balances.filter(([, v]) => v !== 0).map(([cur, v]) => (
                <SumRow key={cur} label={v > 0 ? t("partner.profile.owesYou") : t("partner.profile.youOwe")} value={money(Math.abs(v), cur)} green={v > 0} />
              ))}
            </Card>
          </>
        ) : null}
        <Card list>
          {stores && stores.length > 1 ? <Li icon="storefront" title={t("partner.profile.switchStore")} sub={store.name} onPress={() => setSheet("store")} /> : null}
          <Li icon="globe" title={t("profile.language")} sub={LOCALE_NAMES[locale]} onPress={() => setSheet("lang")} />
          <Li icon="palette" title={t("profile.theme")} sub={t(`profile.themes.${theme}`)} onPress={() => setSheet("theme")} last />
        </Card>
        <Card list>
          <Li icon="lifebuoy" title={t("support.entry")} badge={<SupportBadge />} onPress={() => router.push("/support")} />
          <Li icon="fork-knife" title={t("partner.profile.orderFood")} onPress={() => { setCustomerMode(true); router.replace("/"); }} last />
        </Card>
        <AccountCard />
        <LogoutBtn onDone={() => router.replace("/")} />
      </ScrollView>
      <LanguageSheet visible={sheet === "lang"} onClose={() => setSheet(null)} />
      <ThemeSheet visible={sheet === "theme"} onClose={() => setSheet(null)} />
      <Sheet visible={sheet === "store"} onClose={() => setSheet(null)}>
        <View style={{ paddingHorizontal: 18, paddingBottom: 12 }}>
          <T bold size={22}>{t("partner.stores.title")}</T>
          {stores?.map((x, i) => (
            <Li key={x.id} icon="storefront" title={x.name} sub={tr(x.address)} last={i === stores.length - 1} right={x.id === store.id ? <Icon name="check" size={20} color={th.primary} /> : <View />} onPress={() => { setPartnerStoreId(x.id); setSheet(null); }} />
          ))}
        </View>
      </Sheet>
    </View>
  );
}
