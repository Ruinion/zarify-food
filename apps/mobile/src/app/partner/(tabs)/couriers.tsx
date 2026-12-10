import { pollMs } from "@zarify/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiError, Btn, Card, Empty, Hint, Icon, Loading, PatternBg, Row, Sheet, T, useMoney, useTheme } from "@zarify/app-kit";
import { useState } from "react";
import { FlatList, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { errorText, useT } from "../../../lib/i18n";
import { call } from "../../../lib/links";
import { type StoreCourier, usePartnerStores } from "../../../lib/partner";

export default function Couriers() {
  const th = useTheme();
  const money = useMoney();
  const { t, start } = useT();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const { store } = usePartnerStores();
  const [pick, setPick] = useState<StoreCourier | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const list = useQuery({
    queryKey: ["partner", "couriers", store?.id],
    queryFn: () => api<StoreCourier[]>(`/partner/stores/${store!.id}/couriers`),
    enabled: !!store,
    refetchInterval: () => pollMs(10_000),
  });
  const handIn = useMutation({
    mutationFn: (c: StoreCourier) => api(`/partner/stores/${store!.id}/couriers/${c.userId}/hand-in`, { body: { amount: c.openCash } }),
    onSuccess: (_r, c) => {
      setDone(t("partner.couriers.done", { amount: money(c.openCash, store!.currency), name: c.user.name || c.user.phone }));
      setPick(null);
      void qc.invalidateQueries({ queryKey: ["partner"] });
    },
  });
  if (!store || list.isLoading) return <Loading />;
  const name = (c: StoreCourier) => c.user.name || c.user.phone;

  return (
    <View style={{ flex: 1 }}>
      <FlatList
        data={store.deliveryMode === "own" ? list.data ?? [] : []}
        keyExtractor={(c) => c.userId}
        refreshing={list.isRefetching}
        onRefresh={() => void list.refetch()}
        contentContainerStyle={{ paddingBottom: 30 }}
        ListHeaderComponent={
          <>
            <View style={{ padding: 16, paddingTop: insets.top + 12, paddingBottom: 18, borderBottomLeftRadius: 26, borderBottomRightRadius: 26, overflow: "hidden" }}>
              <PatternBg />
              <Text style={{ color: "#fff", fontSize: 22, fontWeight: "800", textAlign: start }}>{t("partner.tabs.couriers")}</Text>
              <Text style={{ color: "rgba(255,255,255,.85)", textAlign: start }}>{store.name}</Text>
            </View>
            {store.deliveryMode !== "own" ? <Empty icon="moped" title={t("partner.couriers.platform")} /> : <Hint style={{ margin: 16, marginBottom: 0 }}>{t("partner.couriers.hint")}</Hint>}
            {done ? <Hint icon="check-circle" style={{ margin: 16, marginBottom: 0 }}>{done}</Hint> : null}
            {store.deliveryMode === "own" && list.data?.length === 0 ? <Empty icon="moped" title={t("partner.couriers.none")} /> : null}
          </>
        }
        renderItem={({ item: c }) => (
          <Card style={{ marginTop: 12, marginBottom: 0 }}>
            <Row>
              <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: "#E5F3F7", alignItems: "center", justifyContent: "center" }}>
                <Icon name="moped" size={24} color={th.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <T bold>{name(c)}</T>
                <Row gap={6}>
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.online ? "#16A34A" : th.line }} />
                  <T muted size={13}>{c.online ? t("partner.couriers.online") : t("partner.couriers.offline")}</T>
                </Row>
              </View>
              <Btn kind="secondary" icon="phone" label={t("courier.common.call")} style={{ paddingVertical: 8 }} onPress={() => call(c.user.phone)} />
            </Row>
            <Row style={{ justifyContent: "space-between", marginTop: 10 }}>
              <T bold={c.openCash > 0}>{c.openCash ? t("partner.couriers.openCash", { amount: money(c.openCash, store.currency) }) : t("partner.couriers.noCash")}</T>
              {c.openCash > 0 ? <Btn icon="money" title={t("partner.couriers.accept")} style={{ paddingVertical: 10 }} onPress={() => { setDone(null); setPick(c); }} /> : null}
            </Row>
          </Card>
        )}
      />
      <Sheet visible={!!pick} onClose={() => setPick(null)}>
        {pick ? (
          <View style={{ paddingHorizontal: 18, paddingBottom: 16, gap: 8 }}>
            <T bold size={22}>{t("partner.couriers.confirmTitle", { amount: money(pick.openCash, store.currency) })}</T>
            <T muted>{t("partner.couriers.confirmText", { name: name(pick) })}</T>
            {handIn.error ? <Hint icon="warning-circle" tone="warn">{errorText(t, (handIn.error as ApiError).code)}</Hint> : null}
            <Btn title={t("partner.couriers.confirm")} loading={handIn.isPending} onPress={() => handIn.mutate(pick)} style={{ marginTop: 6 }} />
            <Btn kind="secondary" title={t("partner.common.cancel")} onPress={() => setPick(null)} />
          </View>
        ) : null}
      </Sheet>
    </View>
  );
}
