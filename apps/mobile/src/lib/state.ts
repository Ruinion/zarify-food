import type { Locale, LocalizedText, ThemeName } from "@zarify/shared";
import { cartLineKey, quantityStep } from "@zarify/shared";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { api, type Address, setApiToken, setOnUnauthorized, type User } from "./api";
import { deviceLocale, i18next } from "./i18n";
import { queryClient } from "./query";
import { jsonStorage, tokenStorage } from "@zarify/app-kit";

// ---------- settings: language, theme, current address ----------

interface Settings {
  locale: Locale;
  theme: ThemeName;
  /** The city they chose, or that of their address; `useCity` tells the one in use. */
  city: string;
  address: Omit<Address, "id"> | null;
  /** Couriers and partner staff can switch to ordering food like a customer. */
  customerMode: boolean;
  setCustomerMode: (on: boolean) => void;
  /** Venue the partner section shows, for staff of several venues. */
  partnerStoreId: string | null;
  setPartnerStoreId: (id: string | null) => void;
  setLocale: (l: Locale) => void;
  setTheme: (t: ThemeName) => void;
  /** Look at another city: an address and a cart belong to the city they were made in. */
  setCity: (id: string) => void;
  /** `city`: the one the address is in. */
  setAddress: (a: Omit<Address, "id">, city?: string) => void;
}

export const useSettings = create<Settings>()(
  persist(
    (set, get) => ({
      locale: deviceLocale(),
      theme: "registan",
      city: "samarkand",
      address: null,
      customerMode: false,
      setCustomerMode: (customerMode) => set({ customerMode }),
      partnerStoreId: null,
      setPartnerStoreId: (partnerStoreId) => set({ partnerStoreId }),
      setLocale: (locale) => {
        void i18next.changeLanguage(locale);
        set({ locale });
      },
      setTheme: (theme) => set({ theme }),
      setCity: (city) => {
        useCart.getState().clear();
        set({ city, address: null });
      },
      setAddress: (address, city = get().city) => {
        if (city !== get().city) useCart.getState().clear();
        set({ address, city });
      },
    }),
    {
      name: "settings",
      storage: jsonStorage,
      onRehydrateStorage: () => (s) => {
        if (s) void i18next.changeLanguage(s.locale);
      },
    },
  ),
);
void i18next.changeLanguage(useSettings.getState().locale);

// ---------- role sections ----------

/** Where a signed-in user starts: their work section, or the customer screens. */
export function homeFor(user: User | null, customerMode: boolean): "/" | "/courier" | "/partner" {
  if (!user || customerMode) return "/";
  if (user.role === "courier") return "/courier";
  if (user.role === "store_staff") return "/partner";
  return "/";
}

// ---------- auth ----------

interface Auth {
  ready: boolean;
  token: string | null;
  user: User | null;
  init: () => Promise<void>;
  signIn: (token: string, user: User) => Promise<void>;
  setUser: (u: User) => void;
  signOut: () => Promise<void>;
}

/** This phone's Expo push token, once registered; signing out unregisters it so the next user gets its notifications. */
let pushToken: string | null = null;
export function setPushToken(t: string | null) {
  pushToken = t;
}

export const useAuth = create<Auth>()((set) => ({
  ready: false,
  token: null,
  user: null,
  async init() {
    const token = await tokenStorage.get();
    setApiToken(token);
    if (token) {
      try {
        set({ token, user: await api<User>("/me") });
      } catch {
        // Offline: keep the token and retry later; a 401 signs out via onUnauthorized.
        set({ token });
      }
    }
    set({ ready: true });
  },
  async signIn(token, user) {
    useSettings.setState({ customerMode: false });
    await tokenStorage.set(token);
    setApiToken(token);
    set({ token, user });
  },
  setUser: (user) => set({ user }),
  async signOut() {
    useSettings.setState({ customerMode: false });
    const push = pushToken;
    pushToken = null; // before the request: a 401 on it signs out again
    if (push) await api("/me/push-token", { method: "DELETE", body: { token: push } }).catch(() => undefined);
    await tokenStorage.set(null);
    setApiToken(null);
    // The next person on this phone starts afresh: no orders, address or cart of this one.
    useSettings.setState({ address: null, partnerStoreId: null });
    useCart.getState().clear();
    queryClient.clear();
    set({ token: null, user: null });
  },
}));
setOnUnauthorized(() => void useAuth.getState().signOut());

// ---------- cart: one store at a time ----------

export interface CartItem {
  menuItemId: string;
  quantity: number;
  unit: "pcs" | "kg";
  /** Price when added; the server re-prices at checkout. */
  price: number;
  name: LocalizedText;
  emoji: string;
  imageUrl: string;
  /** Localized portion label; a plain string in carts saved by older versions. */
  weightLabel: LocalizedText | string | null;
  /** Chosen sizes and extras; `price` already includes theirs. Missing in carts saved by older versions. */
  options?: CartOption[];
}

export interface CartOption {
  id: string;
  name: LocalizedText;
  price: number;
}

/** A cart line's key: the same dish with other options is another line. */
export const lineKey = (i: Pick<CartItem, "menuItemId" | "options">) => cartLineKey(i.menuItemId, (i.options ?? []).map((o) => o.id));

interface Cart {
  storeId: string | null;
  storeName: string;
  items: Record<string, CartItem>;
  /** Adds one step, or `quantity`. Returns false when the item is from another store (the UI asks before clearing). */
  add: (store: { id: string; name: string }, item: Omit<CartItem, "quantity">, force?: boolean, quantity?: number) => boolean;
  /** Take one step off a line, by its `lineKey`. */
  dec: (key: string) => void;
  clear: () => void;
  replaceWith: (store: { id: string; name: string }, items: CartItem[]) => void;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export const useCart = create<Cart>()(
  persist(
    (set, get) => ({
      storeId: null,
      storeName: "",
      items: {},
      add(store, item, force = false, quantity = quantityStep(item.unit)) {
        const s = get();
        if (s.storeId && s.storeId !== store.id && Object.keys(s.items).length && !force) return false;
        const base = s.storeId === store.id ? s.items : {};
        const key = lineKey(item);
        const q = round1((base[key]?.quantity ?? 0) + quantity);
        set({ storeId: store.id, storeName: store.name, items: { ...base, [key]: { ...item, quantity: q } } });
        return true;
      },
      dec(id) {
        const items = { ...get().items };
        const it = items[id];
        if (!it) return;
        const q = round1(it.quantity - quantityStep(it.unit));
        if (q <= 0) delete items[id];
        else items[id] = { ...it, quantity: q };
        set(Object.keys(items).length ? { items } : { items, storeId: null, storeName: "" });
      },
      clear: () => set({ storeId: null, storeName: "", items: {} }),
      replaceWith: (store, items) =>
        set({ storeId: store.id, storeName: store.name, items: Object.fromEntries(items.map((i) => [lineKey(i), i])) }),
    }),
    { name: "cart", storage: jsonStorage },
  ),
);

export function cartCount(items: Record<string, CartItem>): number {
  return Object.values(items).reduce((a, i) => a + (i.unit === "kg" ? 1 : i.quantity), 0);
}
export function cartSubtotal(items: Record<string, CartItem>): number {
  return Object.values(items).reduce((a, i) => a + Math.round(i.price * i.quantity), 0);
}
