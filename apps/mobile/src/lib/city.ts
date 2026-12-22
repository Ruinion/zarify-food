import { useQuery } from "@tanstack/react-query";
import { api, type City } from "./api";
import { nearest } from "./geo";
import { useSettings } from "./state";

/**
 * The city the customer orders in: the one nearest their delivery address, else the one they chose, else the
 * first that is open. `id` is the saved choice until the list arrives.
 */
export function useCity() {
  const { city: chosen, address } = useSettings();
  const q = useQuery({ queryKey: ["cities"], queryFn: () => api<City[]>("/cities") });
  const cities = q.data ?? [];
  const city = (address ? nearest(cities, address) : cities.find((c) => c.id === chosen)) ?? cities[0];
  return { city, id: city?.id ?? chosen, cities, isPending: q.isPending };
}
