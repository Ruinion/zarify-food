import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Location from "expo-location";
import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api, type Address, type City } from "../lib/api";
import { useT } from "../lib/i18n";
import { useAuth, useSettings } from "../lib/state";
import { Bar, Btn, Card, Chip, Li, Row, T } from "../ui/kit";
import { useTheme } from "../ui/theme";

type Draft = Omit<Address, "id">;

/** Demo landmarks in Samarkand (from the prototype) until the OSM map picker is added. */
const PRESETS: Draft[] = [
  { street: "Регистан, ул. Регистан, 1", lat: 39.6548, lng: 66.9757 },
  { street: "ул. Пушкина, 5", lat: 39.6522, lng: 66.9605 },
  { street: "Университетский бульвар, 15", lat: 39.651, lng: 66.959 },
  { street: "ул. Гагарина, 72", lat: 39.662, lng: 66.942 },
].map((a) => ({ ...a, entrance: "", floor: "", flat: "", intercom: "", comment: "", label: "" }));

export default function AddressScreen() {
  const th = useTheme();
  const { t, start } = useT();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const { address, setAddress, city } = useSettings();
  const signedIn = !!useAuth((s) => s.token);
  const cities = useQuery({ queryKey: ["cities"], queryFn: () => api<City[]>("/cities") });
  const centre = cities.data?.find((c) => c.id === city);
  const [d, setD] = useState<Draft>(address ?? { ...PRESETS[0]!, street: "" });
  const [locErr, setLocErr] = useState(false);
  const saved = useQuery({ queryKey: ["addresses"], queryFn: () => api<Address[]>("/me/addresses"), enabled: signedIn });
  const save = useMutation({
    mutationFn: (label: string) => api<Address>("/me/addresses", { body: { ...d, label } }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["addresses"] }),
  });

  const useMyLocation = async () => {
    setLocErr(false);
    const perm = await Location.requestForegroundPermissionsAsync();
    if (perm.status !== "granted") return setLocErr(true);
    const pos = await Location.getCurrentPositionAsync({});
    const { latitude: lat, longitude: lng } = pos.coords;
    let street = "";
    try {
      const [g] = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
      street = [g?.street, g?.streetNumber].filter(Boolean).join(", ");
    } catch {
      // Reverse geocoding is not available everywhere (e.g. web); the user types the street.
    }
    setD({ ...d, lat, lng, street: street || d.street });
  };

  const field = (k: keyof Draft, label: string, props: Partial<React.ComponentProps<typeof TextInput>> = {}, grow = false) => (
    <View style={{ backgroundColor: th.background, borderRadius: 14, paddingVertical: 8, paddingHorizontal: 14, marginBottom: 10, flex: grow ? 1 : undefined }}>
      <T muted size={12}>{label}</T>
      <TextInput value={String(d[k] ?? "")} onChangeText={(v) => setD({ ...d, [k]: v })} placeholderTextColor={th.muted} style={{ fontSize: 16, color: th.text, paddingVertical: 2, textAlign: start }} {...props} />
    </View>
  );
  const ok = d.street.trim().length > 2;
  const apply = () => {
    setAddress({ ...d, lat: d.lat || centre?.lat || 0, lng: d.lng || centre?.lng || 0 });
    router.back();
  };

  return (
    <View style={{ flex: 1 }}>
      <Bar title={t("address.title")} />
      <ScrollView contentContainerStyle={{ paddingVertical: 6 }} keyboardShouldPersistTaps="handled">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingVertical: 8 }}>
          <Chip label={`📍 ${t("address.myLocation")}`} onPress={useMyLocation} />
          {[...(saved.data ?? []), ...PRESETS].slice(0, 8).map((a: Draft & { id?: string }, i) => (
            <Chip key={a.id ?? `p${i}`} label={`${a.label ? `${a.label} · ` : ""}${a.street.split(",")[0]}`} onPress={() => setD({ ...a })} />
          ))}
        </ScrollView>
        {locErr ? <T style={{ color: th.danger, paddingHorizontal: 16 }}>{t("address.locationDenied")}</T> : null}
        <Card>
          {field("street", t("address.street"))}
          <Row gap={8}>
            {field("entrance", t("address.entrance"), { keyboardType: "number-pad" }, true)}
            {field("floor", t("address.floor"), { keyboardType: "number-pad" }, true)}
            {field("flat", t("address.flat"), { keyboardType: "number-pad" }, true)}
            {field("intercom", t("address.intercom"), {}, true)}
          </Row>
          {field("comment", t("address.comment"), { placeholder: t("address.commentPh") })}
          {signedIn ? (
            <Row gap={8}>
              <Btn kind="secondary" style={{ flex: 1, paddingVertical: 12 }} title={`🏠 ${t("address.saveHome")}`} disabled={!ok} onPress={() => save.mutate(t("address.home"))} />
              <Btn kind="secondary" style={{ flex: 1, paddingVertical: 12 }} title={`💼 ${t("address.saveWork")}`} disabled={!ok} onPress={() => save.mutate(t("address.work"))} />
            </Row>
          ) : null}
        </Card>
        {saved.data?.length ? (
          <Card>
            <T bold size={17}>{t("address.saved")}</T>
            {saved.data.map((a, i) => (
              <Li key={a.id} icon={i === 0 ? "🏠" : "💼"} title={a.label || a.street} sub={a.street} onPress={() => setD({ ...a })} last={i === saved.data!.length - 1} />
            ))}
          </Card>
        ) : null}
      </ScrollView>
      <View style={{ padding: 16, paddingBottom: insets.bottom + 12, backgroundColor: th.card, borderTopWidth: 1, borderTopColor: th.line }}>
        <Btn title={t("address.deliverHere")} disabled={!ok} onPress={apply} />
      </View>
    </View>
  );
}
