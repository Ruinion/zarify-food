import { useMutation } from "@tanstack/react-query";
import { type ApiError, Bar, Btn, Card, Chip, Hint, Icon, type IconName, Li, Row, T, useTheme } from "@zarify/app-kit";
import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api, type City, type User } from "../lib/api";
import { errorText, useT } from "../lib/i18n";
import { useCity } from "../lib/city";
import { useAuth, useSettings } from "../lib/state";
import { CitySheet } from "../ui/settings";

const VEHICLES = ["foot", "bike", "scooter", "car"] as const;
type Vehicle = (typeof VEHICLES)[number];
const ICONS: Record<Vehicle, IconName> = { foot: "person-simple-walk", bike: "bicycle", scooter: "moped", car: "car" };
const HOW: IconName[] = ["timer", "money", "coins"];

/** A customer applies to deliver for Shaeen Adolt; the account waits for an admin's approval. */
export default function CourierApply() {
  const th = useTheme();
  const { t, tr, start } = useT();
  const insets = useSafeAreaInsets();
  const user = useAuth((s) => s.user);
  const [name, setName] = useState(user?.name ?? "");
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);
  // Where they will work: the city they order in, unless they choose another; admins can change it.
  const here = useCity();
  const [picked, setPicked] = useState<City | null>(null);
  const [cityOpen, setCityOpen] = useState(false);
  const city = picked ?? here.city;
  const send = useMutation({
    mutationFn: () => api<User>("/me/courier-application", { body: { name: name.trim(), vehicle, cityId: city?.id } }),
    onSuccess: (u) => {
      useAuth.getState().setUser(u);
      useSettings.getState().setCustomerMode(false);
      router.replace("/courier");
    },
  });
  const ok = name.trim().length >= 2 && !!vehicle;

  return (
    <View style={{ flex: 1 }}>
      <Bar title={t("apply.title")} />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 30 }}>
        <T size={16} style={{ marginHorizontal: 16, marginTop: 4 }}>{t("apply.lead")}</T>
        <Card style={{ marginTop: 14, gap: 12 }}>
          {(["how1", "how2", "how3"] as const).map((k, i) => (
            <Row key={k} style={{ alignItems: "flex-start" }}>
              <View style={{ width: 28, alignItems: "center" }}><Icon name={HOW[i]!} size={22} color={th.primary} /></View>
              <T style={{ flex: 1 }}>{t(`apply.${k}`)}</T>
            </Row>
          ))}
        </Card>
        <Card>
          <View style={{ backgroundColor: th.background, borderRadius: 14, paddingVertical: 8, paddingHorizontal: 14 }}>
            <T muted size={12}>{t("apply.name")}</T>
            <TextInput
              testID="apply-name"
              value={name}
              onChangeText={setName}
              autoComplete="name"
              maxLength={60}
              style={{ fontSize: 16, color: th.text, paddingVertical: 2, textAlign: start }}
            />
          </View>
          {here.cities.length > 1 && city ? <Li icon="map-pin" title={tr(city.name)} sub={t("address.city")} onPress={() => setCityOpen(true)} last /> : null}
          <T bold style={{ marginTop: 16, marginBottom: 8 }}>{t("apply.vehicle")}</T>
          <Row gap={8} style={{ flexWrap: "wrap" }}>
            {VEHICLES.map((v) => (
              <Chip key={v} icon={ICONS[v]} label={t(`courier.vehicles.${v}`)} on={vehicle === v} onPress={() => setVehicle(v)} />
            ))}
          </Row>
        </Card>
        <Hint icon="identification-card" style={{ marginHorizontal: 16 }}>{t("apply.note")}</Hint>
        {send.error ? <Hint icon="warning-circle" tone="warn" style={{ margin: 16, marginBottom: 0 }}>{errorText(t, (send.error as ApiError).code)}</Hint> : null}
        <Btn title={t("apply.submit")} disabled={!ok} loading={send.isPending} style={{ margin: 16 }} onPress={() => send.mutate()} />
      </ScrollView>
      <CitySheet visible={cityOpen} cities={here.cities} value={city?.id} onPick={setPicked} onClose={() => setCityOpen(false)} />
    </View>
  );
}
