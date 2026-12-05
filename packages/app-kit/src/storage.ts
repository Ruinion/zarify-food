import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { createJSONStorage } from "zustand/middleware";

/** Non-secret app state (settings, cart): AsyncStorage (localStorage on web). */
export const jsonStorage = createJSONStorage(() => AsyncStorage);

/** The auth token: Keychain/Keystore on devices; localStorage on web (no secure store there). */
export const tokenStorage = {
  async get(): Promise<string | null> {
    return Platform.OS === "web" ? AsyncStorage.getItem("token") : SecureStore.getItemAsync("token");
  },
  async set(v: string | null) {
    if (Platform.OS === "web") return v ? AsyncStorage.setItem("token", v) : AsyncStorage.removeItem("token");
    return v ? SecureStore.setItemAsync("token", v) : SecureStore.deleteItemAsync("token");
  },
};
