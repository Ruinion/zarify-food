"use client";

import { pollMs } from "@zarify/shared";
import { useQuery } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api } from "./api";
import type { PartnerStore, PartnerSummary, StoreProfile } from "./types";

/** Where the venue the partner web shows is remembered. */
export const STORE_KEY = "zarify-web-store";

interface Current {
  stores: PartnerStore[];
  store: PartnerStore;
  profile: StoreProfile | undefined;
  /** Owners and managers change the menu, hours and see money; cashiers only work orders. */
  canManage: boolean;
  setStoreId: (id: string) => void;
}

const Ctx = createContext<Current | null>(null);

export function useStoresQuery(enabled: boolean) {
  return useQuery({ queryKey: ["partner", "stores"], queryFn: () => api<PartnerStore[]>("/partner/stores"), enabled });
}

/** The venue the staff member is working with now (chosen one, else the first). */
export function CurrentStoreProvider({ stores, children }: { stores: PartnerStore[]; children: ReactNode }) {
  const [chosen, setChosen] = useState<string | null>(null);
  useEffect(() => setChosen(window.localStorage.getItem(STORE_KEY)), []);
  const setStoreId = useCallback((id: string) => {
    window.localStorage.setItem(STORE_KEY, id);
    setChosen(id);
  }, []);
  const store = stores.find((s) => s.id === chosen) ?? stores[0]!;
  const profile = useQuery({ queryKey: ["partner", "profile", store.id], queryFn: () => api<StoreProfile>(`/partner/stores/${store.id}/profile`) });
  const canManage = profile.data ? profile.data.role !== "cashier" : false;
  return <Ctx.Provider value={{ stores, store, profile: profile.data, canManage, setStoreId }}>{children}</Ctx.Provider>;
}

export function useCurrentStore() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useCurrentStore outside CurrentStoreProvider");
  return v;
}

/** Tab counters and today's figures; polled so new orders show up (realtime comes later). */
export function usePartnerSummary(storeId: string) {
  return useQuery({ queryKey: ["partner", "summary", storeId], queryFn: () => api<PartnerSummary>(`/partner/stores/${storeId}/summary`), refetchInterval: () => pollMs(5000) });
}
