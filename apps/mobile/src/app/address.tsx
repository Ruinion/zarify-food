import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Location from "expo-location";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api, type Address, type ApiError } from "../lib/api";
import { useCity } from "../lib/city";
import { nearest } from "../lib/geo";
import { DICTS, errorText, useT } from "../lib/i18n";
import { useAuth, useSettings } from "../lib/state";
import { Bar, Btn, Card, Chip, Field, FormScroll, Hint, type IconName, Li, Row, SearchField, T, useTheme } from "@zarify/app-kit";
import { Map, type MapPoint } from "../ui/map";
import { CitySheet } from "../ui/settings";

type Draft = Omit<Address, "id">;
type Place = { street: string; label: string; lat: number; lng: number };
const EMPTY: Draft = { street: "", lat: 0, lng: 0, entrance: "", floor: "", flat: "", intercom: "", comment: "", label: "" };

/** The icon of a saved address: by its label, in whichever language it was saved. */
function labelIcon(label: string | null | undefined): IconName {
  const dicts = Object.values(DICTS);
  return dicts.some((x) => x.address.home === label) ? "house" : dicts.some((x) => x.address.work === label) ? "briefcase" : "map-pin";
}

export default function AddressScreen() {
  const th = useTheme();
  const { t, tr, locale } = useT();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const { address, setAddress, setCity } = useSettings();
  const { city: centre, id: city, cities } = useCity();
  const [cityOpen, setCityOpen] = useState(false);
  const signedIn = !!useAuth((s) => s.token);
  const [d, setD] = useState<Draft>(address ?? EMPTY);
  // As it is now, for steps that wait for a lookup while the user goes on.
  const latest = useRef(d);
  latest.current = d;
  const [locErr, setLocErr] = useState(false);
  // Where the map is told to go; the pin's position is d.lat/d.lng.
  const [view, setView] = useState<MapPoint | null>(address ? { lat: address.lat, lng: address.lng } : null);
  useEffect(() => {
    if (!view && centre) setView({ lat: centre.lat, lng: centre.lng });
  }, [view, centre]);
  const [looking, setLooking] = useState(false);
  const lookup = useRef(0);
  // A street typed by hand is kept when the pin moves.
  const typed = useRef(false);
  /** What is missing or needs a look before this address can be used. */
  const [note, setNote] = useState<"needStreet" | "checkPin" | "movePin" | null>(null);
  /** The city an address in this place belongs to. */
  const cityAt = (p: MapPoint) => nearest(cities, p)?.id ?? city;
  /** The pin moved: fill in the street from the map, unless the user has since moved it again. */
  const pinAt = async (p: MapPoint, street?: string) => {
    setD((x) => ({ ...x, lat: p.lat, lng: p.lng, ...(street ? { street } : {}) }));
    setNote(null);
    const n = ++lookup.current;
    if (street || typed.current) return setLooking(false);
    setLooking(true);
    try {
      const r = await api<Place>(`/geo/reverse?lat=${p.lat}&lng=${p.lng}&lang=${locale}&city=${cityAt(p)}`);
      if (n === lookup.current && r.street) setD((x) => ({ ...x, street: r.street }));
    } catch {
      // No geocoder: the user types the street.
    } finally {
      if (n === lookup.current) setLooking(false);
    }
  };
  const goTo = (p: MapPoint, street?: string) => {
    typed.current = false;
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
    queryFn: () => api<Place[]>(`/geo/search?q=${encodeURIComponent(qDebounced)}&lang=${locale}&city=${city}`),
    enabled: qDebounced.length >= 3,
    staleTime: 600_000,
  });
  const saved = useQuery({ queryKey: ["addresses"], queryFn: () => api<Address[]>("/me/addresses"), enabled: signedIn });
  const save = useMutation({
    mutationFn: (label: string) => api<Address>("/me/addresses", { body: { ...latest.current, label } }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["addresses"] }),
  });

  const useMyLocation = async () => {
    setLocErr(false);
    const perm = await Location.requestForegroundPermissionsAsync();
    if (perm.status !== "granted") return setLocErr(true);
    const pos = await Location.getCurrentPositionAsync({});
    goTo({ lat: pos.coords.latitude, lng: pos.coords.longitude });
  };

  const field = (k: keyof Draft, label: string, props: Partial<React.ComponentProps<typeof Field>> = {}) => (
    <Field
      label={label}
      value={String(d[k] ?? "")}
      onChangeText={(v) => {
        if (k === "street") {
          typed.current = !!v.trim();
          setNote(null);
        }
        setD({ ...d, [k]: v });
      }}
      {...props}
    />
  );
  const choose = (a: Address) => {
    lookup.current++; // an answer still on its way is about the place before
    typed.current = false;
    setNote(null);
    setLooking(false);
    setD({ ...a });
    setView({ lat: a.lat, lng: a.lng });
  };
  const [placing, setPlacing] = useState(false);
  /** Is the address complete? Without a pin, puts it on the typed street for the user to check, or asks them to. */
  const complete = async () => {
    const street = d.street.trim();
    if (street.length < 3) {
      setNote("needStreet");
      return false;
    }
    if (d.lat) return true;
    setPlacing(true);
    const [at] = await api<Place[]>(`/geo/search?q=${encodeURIComponent(street)}&lang=${locale}&city=${city}`).catch(() => []);
    setPlacing(false);
    if (latest.current.lat) return true; // the user moved the map meanwhile
    if (!at) {
      setNote("movePin");
      return false;
    }
    setView({ lat: at.lat, lng: at.lng });
    setD((x) => ({ ...x, lat: at.lat, lng: at.lng }));
    setNote("checkPin");
    return false;
  };
  const apply = async () => {
    if (!(await complete())) return;
    setAddress(latest.current, cityAt(latest.current));
    router.back();
  };
  const saveAs = async (label: string) => {
    if (await complete()) save.mutate(label);
  };

  return (
    <View style={{ flex: 1 }}>
      <Bar title={t("address.title")} />
      <FormScroll contentContainerStyle={{ paddingBottom: 6 }}>
        {view ? <Map height={260} center={view} picker onCenter={(p) => void pinAt(p)} /> : <View style={{ height: 260, backgroundColor: th.line }} />}
        {cities.length > 1 && centre ? (
          <Card list style={{ marginTop: 10 }}>
            <Li icon="map-pin" title={tr(centre.name)} sub={t("address.city")} onPress={() => setCityOpen(true)} last />
          </Card>
        ) : null}
        <View style={{ paddingHorizontal: 16, paddingTop: 8 }}>
          <T muted size={13} style={{ lineHeight: 18 }}>{t("address.mapHint")}</T>
          <SearchField testID="address-search" value={q} onChangeText={setQ} placeholder={t("address.search")} busy={found.isFetching} style={{ marginTop: 8, backgroundColor: th.card }} />
        </View>
        {qDebounced.length >= 3 && found.data ? (
          <Card list>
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
              <T muted style={{ paddingVertical: 12 }}>{t("address.noResults")}</T>
            )}
          </Card>
        ) : null}
        {found.error ? <T style={{ color: th.danger, paddingHorizontal: 16, marginTop: 6 }}>{t("address.searchFailed")}</T> : null}
        <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingVertical: 8 }}>
          <Chip icon="crosshair" label={t("address.myLocation")} onPress={useMyLocation} />
          {(saved.data ?? []).slice(0, 8).map((a) => (
            <Chip key={a.id} icon={labelIcon(a.label)} label={a.label || a.street.split(",")[0]!} onPress={() => choose(a)} />
          ))}
        </ScrollView>
        {locErr ? <T style={{ color: th.danger, paddingHorizontal: 16 }}>{t("address.locationDenied")}</T> : null}
        <Card style={{ gap: 10 }}>
          {field("street", looking ? `${t("address.street")} · ${t("address.finding")}` : t("address.street"))}
          <Row gap={10}>
            {field("entrance", t("address.entrance"), { keyboardType: "number-pad", style: { flex: 1 } })}
            {field("floor", t("address.floor"), { keyboardType: "number-pad", style: { flex: 1 } })}
          </Row>
          <Row gap={10}>
            {field("flat", t("address.flat"), { keyboardType: "number-pad", style: { flex: 1 } })}
            {field("intercom", t("address.intercom"), { style: { flex: 1 } })}
          </Row>
          {field("comment", t("address.comment"), { placeholder: t("address.commentPh") })}
          {signedIn ? (
            <View style={{ gap: 8, marginTop: 2 }}>
              <T muted size={13}>{t("address.saveAs")}</T>
              <Row gap={10}>
                {(["home", "work"] as const).map((k) => {
                  const label = t(`address.${k}`);
                  const mine = save.variables === label;
                  return <Btn key={k} size="sm" kind="secondary" style={{ flex: 1 }} icon={mine && save.isSuccess ? "check" : k === "home" ? "house" : "briefcase"} title={label} loading={mine && save.isPending} onPress={() => void saveAs(label)} />;
                })}
              </Row>
              {save.error ? <Hint icon="warning-circle" tone="warn">{errorText(t, (save.error as ApiError).code)}</Hint> : null}
            </View>
          ) : null}
        </Card>
        {saved.data?.length ? (
          <Card style={{ paddingBottom: 2 }}>
            <T bold size={17}>{t("address.saved")}</T>
            {saved.data.map((a, i) => (
              <Li key={a.id} icon={labelIcon(a.label)} title={a.label || a.street} sub={a.label ? a.street : undefined} onPress={() => choose(a)} last={i === saved.data!.length - 1} />
            ))}
          </Card>
        ) : null}
      </FormScroll>
      <View style={{ padding: 16, paddingBottom: insets.bottom + 12, backgroundColor: th.card, borderTopWidth: 1, borderTopColor: th.line }}>
        {note ? <Hint icon="map-pin" tone="warn" style={{ marginBottom: 10 }}>{t(`address.${note}`)}</Hint> : null}
        <Btn title={t("address.deliverHere")} loading={placing} onPress={() => void apply()} />
      </View>
      <CitySheet
        visible={cityOpen}
        cities={cities}
        value={city}
        onPick={(c) => {
          if (c.id === city) return;
          setCity(c.id);
          choose({ ...EMPTY });
          setView({ lat: c.lat, lng: c.lng });
        }}
        onClose={() => setCityOpen(false)}
      />
    </View>
  );
}
