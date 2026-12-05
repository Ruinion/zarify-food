import type { Locale, LocalizedText, ThemeName } from "@zarify/shared";
import { quantityStep } from "@zarify/shared";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { api, type Address, setApiToken, setOnUnauthorized, type User } from "./api";
import { deviceLocale, i18next } from "./i18n";
import { jsonStorage, tokenStorage } from "@zarify/app-kit";

// ---------- settings: language, theme, current address ----------

interface Settings {
  locale: Locale;
  theme: ThemeName;
  city: string;
  address: Omit<Address, "id"> | null;
  setLocale: (l: Locale) => void;
  setTheme: (t: ThemeName) => void;
  setAddress: (a: Omit<Address, "id">) => void;
}

export const useSettings = create<Settings>()(
  persist(
    (set) => ({
      locale: deviceLocale(),
      theme: "registan",
      city: "samarkand",
      address: null,
      setLocale: (locale) => {
        void i18next.changeLanguage(locale);
        set({ locale });
      },
      setTheme: (theme) => set({ theme }),
      setAddress: (address) => set({ address }),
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
    await tokenStorage.set(token);
    setApiToken(token);
    set({ token, user });
  },
  setUser: (user) => set({ user }),
  async signOut() {
    await tokenStorage.set(null);
    setApiToken(null);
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
}

interface Cart {
  storeId: string | null;
  storeName: string;
  items: Record<string, CartItem>;
  /** Returns false when the item is from another store (the UI asks before clearing). */
  add: (store: { id: string; name: string }, item: Omit<CartItem, "quantity">, force?: boolean) => boolean;
  dec: (menuItemId: string) => void;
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
      add(store, item, force = false) {
        const s = get();
        if (s.storeId && s.storeId !== store.id && Object.keys(s.items).length && !force) return false;
        const base = s.storeId === store.id ? s.items : {};
        const q = round1((base[item.menuItemId]?.quantity ?? 0) + quantityStep(item.unit));
        set({ storeId: store.id, storeName: store.name, items: { ...base, [item.menuItemId]: { ...item, quantity: q } } });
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
        set({ storeId: store.id, storeName: store.name, items: Object.fromEntries(items.map((i) => [i.menuItemId, i])) }),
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
