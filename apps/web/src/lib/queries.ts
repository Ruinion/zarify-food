"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import type { AdminCourier, AdminStore, AdminSummary } from "./types";

export const useSummary = (enabled = true) =>
  useQuery({ queryKey: ["admin", "summary"], queryFn: () => api<AdminSummary>("/admin/summary"), refetchInterval: 10_000, enabled });

export const useStores = () => useQuery({ queryKey: ["admin", "stores"], queryFn: () => api<AdminStore[]>("/admin/stores") });

export const useCouriers = () => useQuery({ queryKey: ["admin", "couriers"], queryFn: () => api<AdminCourier[]>("/admin/couriers"), refetchInterval: 15_000 });
