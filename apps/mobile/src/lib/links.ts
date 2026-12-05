import { Linking, Platform } from "react-native";

/** Open the phone's map app at a point (OpenStreetMap on web). */
export function openMap(lat: number, lng: number) {
  const url = Platform.select({
    ios: `maps:?daddr=${lat},${lng}`,
    android: `geo:${lat},${lng}?q=${lat},${lng}`,
    default: `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=17/${lat}/${lng}`,
  });
  void Linking.openURL(url);
}

export function call(phone: string) {
  void Linking.openURL(`tel:${phone.replace(/[^\d+]/g, "")}`);
}
