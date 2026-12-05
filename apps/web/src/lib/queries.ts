"use client";

import { pollMs } from "@zarify/shared";
import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import type { AdminCourier, AdminStore, AdminSummary, City, Partner, SupportThread } from "./types";

export const useSummary = (enabled = true) =>
  useQuery({ queryKey: ["admin", "summary"], queryFn: () => api<AdminSummary>("/admin/summary"), refetchInterval: () => pollMs(10_000), enabled });

export const useStores = () => useQuery({ queryKey: ["admin", "stores"], queryFn: () => api<AdminStore[]>("/admin/stores") });

export const useCouriers = () => useQuery({ queryKey: ["admin", "couriers"], queryFn: () => api<AdminCourier[]>("/admin/couriers"), refetchInterval: () => pollMs(15_000) });

export const useInbox = (enabled = true) =>
  useQuery({ queryKey: ["admin", "support"], queryFn: () => api<SupportThread[]>("/admin/support"), refetchInterval: () => pollMs(30_000), enabled });

export const useCities = () => useQuery({ queryKey: ["admin", "cities"], queryFn: () => api<City[]>("/admin/cities") });
export const usePartners = () => useQuery({ queryKey: ["admin", "partners"], queryFn: () => api<Partner[]>("/admin/partners") });
