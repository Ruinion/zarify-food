import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Location from "expo-location";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api, type Address, type City } from "../lib/api";
import { useT } from "../lib/i18n";
import { useAuth, useSettings } from "../lib/state";
import { Bar, Btn, Card, Chip, Icon, Li, Row, T, useTheme } from "@zarify/app-kit";
import { Map, type MapPoint } from "../ui/map";

type Draft = Omit<Address, "id">;
type Place = { street: string; label: string; lat: number; lng: number };
const EMPTY: Draft = { street: "", lat: 0, lng: 0, entrance: "", floor: "", flat: "", intercom: "", comment: "", label: "" };

export default function AddressScreen() {
  const th = useTheme();
  const { t, start, locale } = useT();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const { address, setAddress, city } = useSettings();
  const signedIn = !!useAuth((s) => s.token);
  const cities = useQuery({ queryKey: ["cities"], queryFn: () => api<City[]>("/cities") });
  const centre = cities.data?.find((c) => c.id === city);
  const [d, setD] = useState<Draft>(address ?? EMPTY);
  const [locErr, setLocErr] = useState(false);
  // Where the map is told to go; the pin's position is d.lat/d.lng.
  const [view, setView] = useState<MapPoint | null>(address ? { lat: address.lat, lng: address.lng } : null);
  useEffect(() => {
    if (!view && centre) setView({ lat: centre.lat, lng: centre.lng });
  }, [view, centre]);
  const [looking, setLooking] = useState(false);
  const lookup = useRef(0);
  /** The pin moved: fill in the street from the map, unless the user has since moved it again. */
  const pinAt = async (p: MapPoint, street?: string) => {
    setD((x) => ({ ...x, lat: p.lat, lng: p.lng, ...(street ? { street } : {}) }));
    if (street) return;
    const n = ++lookup.current;
    setLooking(true);
    try {
      const r = await api<Place>(`/geo/reverse?lat=${p.lat}&lng=${p.lng}&lang=${locale}${city ? `&city=${city}` : ""}`);
      if (n === lookup.current && r.street) setD((x) => ({ ...x, street: r.street }));
    } catch {
      // No geocoder: the user types the street.
    } finally {
      if (n === lookup.current) setLooking(false);
    }
  };
  const goTo = (p: MapPoint, street?: string) => {
    setView(p);
    void pinAt(p, street);
  };
  const [q, setQ] = useState("");
  const [qDebounced, setQDebounced] = useState("");
  useEffect(() => {
    const id = setTimeout(() => setQDebounced(q.trim()), 400);
    return () => clearTimeout(id);
  }, [q]);
  const found = useQuery({
    queryKey: ["geo", "search", qDebounced, city, locale],
    queryFn: () => api<Place[]>(`/geo/search?q=${encodeURIComponent(qDebounced)}&lang=${locale}${city ? `&city=${city}` : ""}`),
    enabled: qDebounced.length >= 3,
    staleTime: 600_000,
  });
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
    goTo({ lat: pos.coords.latitude, lng: pos.coords.longitude });
  };

  const field = (k: keyof Draft, label: string, props: Partial<React.ComponentProps<typeof TextInput>> = {}, grow = false) => (
    <View style={{ backgroundColor: th.background, borderRadius: 14, paddingVertical: 8, paddingHorizontal: 14, marginBottom: 10, flex: grow ? 1 : undefined }}>
      <T muted size={12}>{label}</T>
      <TextInput value={String(d[k] ?? "")} onChangeText={(v) => setD({ ...d, [k]: v })} placeholderTextColor={th.muted} style={{ fontSize: 16, color: th.text, paddingVertical: 2, textAlign: start }} {...props} />
    </View>
  );
  const ok = d.street.trim().length > 2 && !!d.lat;
  const apply = () => {
    setAddress(d);
    router.back();
  };

  return (
    <View style={{ flex: 1 }}>
      <Bar title={t("address.title")} />
      <ScrollView contentContainerStyle={{ paddingBottom: 6 }} keyboardShouldPersistTaps="handled">
        {view ? <Map height={260} center={view} picker onCenter={(p) => void pinAt(p)} /> : <View style={{ height: 260, backgroundColor: th.line }} />}
        <View style={{ paddingHorizontal: 16, paddingTop: 8 }}>
          <T muted size={13} style={{ textAlign: start }}>{t("address.mapHint")}</T>
          <View style={{ backgroundColor: th.card, borderRadius: 14, borderWidth: 1, borderColor: th.line, paddingHorizontal: 14, marginTop: 8, flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Icon name="magnifying-glass" size={20} color={th.muted} />
            <TextInput
              testID="address-search"
              value={q}
              onChangeText={setQ}
              placeholder={t("address.search")}
              placeholderTextColor={th.muted}
              accessibilityLabel={t("address.search")}
              style={{ flex: 1, fontSize: 16, color: th.text, paddingVertical: 10, textAlign: start }}
            />
            {found.isFetching ? <ActivityIndicator color={th.primary} /> : null}
          </View>
        </View>
        {qDebounced.length >= 3 && found.data ? (
          <Card>
            {found.data.length ? (
              found.data.map((r, i) => (
                <Li
                  key={`${r.lat},${r.lng}`}
                  icon="map-pin"
                  title={r.street}
                  sub={r.label}
                  last={i === found.data!.length - 1}
                  onPress={() => {
                    setQ("");
                    setQDebounced("");
                    goTo({ lat: r.lat, lng: r.lng }, r.street);
                  }}
                />
              ))
            ) : (
              <T muted>{t("address.noResults")}</T>
            )}
          </Card>
        ) : null}
        {found.error ? <T style={{ color: th.danger, paddingHorizontal: 16, marginTop: 6 }}>{t("address.searchFailed")}</T> : null}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingVertical: 8 }}>
          <Chip icon="crosshair" label={t("address.myLocation")} onPress={useMyLocation} />
          {(saved.data ?? []).slice(0, 8).map((a) => (
            <Chip key={a.id} label={`${a.label ? `${a.label} · ` : ""}${a.street.split(",")[0]}`} onPress={() => { setD({ ...a }); setView({ lat: a.lat, lng: a.lng }); }} />
          ))}
        </ScrollView>
        {locErr ? <T style={{ color: th.danger, paddingHorizontal: 16 }}>{t("address.locationDenied")}</T> : null}
        <Card>
          {field("street", looking ? `${t("address.street")} · ${t("address.finding")}` : t("address.street"))}
          <Row gap={8}>
            {field("entrance", t("address.entrance"), { keyboardType: "number-pad" }, true)}
            {field("floor", t("address.floor"), { keyboardType: "number-pad" }, true)}
            {field("flat", t("address.flat"), { keyboardType: "number-pad" }, true)}
            {field("intercom", t("address.intercom"), {}, true)}
          </Row>
          {field("comment", t("address.comment"), { placeholder: t("address.commentPh") })}
          {signedIn ? (
            <Row gap={8}>
              <Btn kind="secondary" style={{ flex: 1, paddingVertical: 12 }} icon="house" title={t("address.saveHome")} disabled={!ok} onPress={() => save.mutate(t("address.home"))} />
              <Btn kind="secondary" style={{ flex: 1, paddingVertical: 12 }} icon="briefcase" title={t("address.saveWork")} disabled={!ok} onPress={() => save.mutate(t("address.work"))} />
            </Row>
          ) : null}
        </Card>
        {saved.data?.length ? (
          <Card>
            <T bold size={17}>{t("address.saved")}</T>
            {saved.data.map((a, i) => (
              <Li key={a.id} icon={i === 0 ? "house" : "briefcase"} title={a.label || a.street} sub={a.street} onPress={() => { setD({ ...a }); setView({ lat: a.lat, lng: a.lng }); }} last={i === saved.data!.length - 1} />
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
