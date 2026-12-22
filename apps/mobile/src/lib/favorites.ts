import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { api, type MenuItem } from "./api";
import { useAuth } from "./state";

const KEY = ["favorites"];

/** Ids of the venues the user saved, newest first (empty when signed out). */
export function useFavorites() {
  const signedIn = !!useAuth((s) => s.token);
  const q = useQuery({ queryKey: KEY, queryFn: () => api<string[]>("/me/favorites"), enabled: signedIn, staleTime: 60_000 });
  return signedIn ? (q.data ?? []) : [];
}

/** Save or unsave a venue at once (optimistic); signed-out users are sent to sign in. */
export function useToggleFavorite() {
  const qc = useQueryClient();
  const signedIn = !!useAuth((s) => s.token);
  const m = useMutation({
    mutationFn: ({ storeId, on }: { storeId: string; on: boolean }) => api(`/me/favorites/${storeId}`, { method: on ? "PUT" : "DELETE" }),
    onMutate: ({ storeId, on }) => {
      const prev = qc.getQueryData<string[]>(KEY) ?? [];
      qc.setQueryData<string[]>(KEY, on ? [storeId, ...prev.filter((x) => x !== storeId)] : prev.filter((x) => x !== storeId));
      return { prev };
    },
    onError: (_e, _v, ctx) => qc.setQueryData(KEY, ctx?.prev),
    onSettled: () => void qc.invalidateQueries({ queryKey: KEY }),
  });
  return (storeId: string, on: boolean) => {
    if (!signedIn) return router.push("/login");
    m.mutate({ storeId, on });
  };
}

/** A saved dish, with its venue: whether it is open now and the currency of its prices. */
export interface FavoriteDish extends MenuItem {
  store: { id: string; slug: string; name: string; currency: string; isOpen: boolean; halal: boolean };
}

const DISHES = ["favorites", "items"];

/** The dishes the user saved, newest first (empty when signed out). */
export function useFavoriteDishes() {
  const signedIn = !!useAuth((s) => s.token);
  const q = useQuery({ queryKey: DISHES, queryFn: () => api<FavoriteDish[]>("/me/favorites/items"), enabled: signedIn, staleTime: 60_000 });
  return { dishes: signedIn ? (q.data ?? []) : [], loading: signedIn && q.isLoading };
}

/** Save or unsave a dish at once (optimistic); signed-out users are sent to sign in. */
export function useToggleFavoriteDish() {
  const qc = useQueryClient();
  const signedIn = !!useAuth((s) => s.token);
  const m = useMutation({
    mutationFn: ({ dish, on }: { dish: FavoriteDish; on: boolean }) => api(`/me/favorites/items/${dish.id}`, { method: on ? "PUT" : "DELETE" }),
    onMutate: ({ dish, on }) => {
      const prev = qc.getQueryData<FavoriteDish[]>(DISHES) ?? [];
      const rest = prev.filter((x) => x.id !== dish.id);
      qc.setQueryData<FavoriteDish[]>(DISHES, on ? [dish, ...rest] : rest);
      return { prev };
    },
    onError: (_e, _v, ctx) => qc.setQueryData(DISHES, ctx?.prev),
    onSettled: () => void qc.invalidateQueries({ queryKey: DISHES }),
  });
  return (dish: FavoriteDish, on: boolean) => {
    if (!signedIn) return router.push("/login");
    m.mutate({ dish, on });
  };
}
