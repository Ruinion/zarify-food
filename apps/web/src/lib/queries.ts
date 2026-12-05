"use client";

import { pollMs } from "@zarify/shared";
import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import type { AdminCourier, AdminStore, AdminSummary, SupportThread } from "./types";

export const useSummary = (enabled = true) =>
  useQuery({ queryKey: ["admin", "summary"], queryFn: () => api<AdminSummary>("/admin/summary"), refetchInterval: () => pollMs(10_000), enabled });

export const useStores = () => useQuery({ queryKey: ["admin", "stores"], queryFn: () => api<AdminStore[]>("/admin/stores") });

export const useCouriers = () => useQuery({ queryKey: ["admin", "couriers"], queryFn: () => api<AdminCourier[]>("/admin/couriers"), refetchInterval: () => pollMs(15_000) });

export const useInbox = (enabled = true) =>
  useQuery({ queryKey: ["admin", "support"], queryFn: () => api<SupportThread[]>("/admin/support"), refetchInterval: () => pollMs(30_000), enabled });
