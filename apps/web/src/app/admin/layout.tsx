"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import type { IconName } from "@zarify/icons/web";
import { Shell } from "@/components/shell";
import { Loading } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { useInbox, useSummary } from "@/lib/queries";

const NAV = [
  { href: "/admin", key: "dashboard", icon: "squares-four" },
  { href: "/admin/orders", key: "orders", icon: "receipt" },
  { href: "/admin/couriers", key: "couriers", icon: "moped" },
  { href: "/admin/payouts", key: "payouts", icon: "wallet" },
  { href: "/admin/applications", key: "applications", icon: "seal-check" },
  { href: "/admin/map", key: "map", icon: "map-trifold" },
  { href: "/admin/stores", key: "stores", icon: "storefront" },
  { href: "/admin/partners", key: "partners", icon: "handshake" },
  { href: "/admin/cities", key: "cities", icon: "city" },
  { href: "/admin/users", key: "users", icon: "users" },
  { href: "/admin/promos", key: "promos", icon: "ticket" },
  { href: "/admin/support", key: "support", icon: "headset" },
  { href: "/admin/audit", key: "audit", icon: "clipboard-text" },
] as const satisfies readonly { href: string; key: string; icon: IconName }[];

export default function AdminLayout({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { t } = useI18n();
  const router = useRouter();
  const isAdmin = user?.role === "admin";
  const summary = useSummary(isAdmin);
  const inbox = useInbox(isAdmin);

  useEffect(() => {
    if (user !== undefined && !isAdmin) router.replace(user?.role === "store_staff" ? "/partner" : "/login");
  }, [user, isAdmin, router]);
  if (!isAdmin) return <Loading />;

  const activeCount = Object.values(summary.data?.active ?? {}).reduce((a, b) => a + (b ?? 0), 0);
  const counts: Partial<Record<(typeof NAV)[number]["key"], number>> = { orders: activeCount, couriers: summary.data?.couriers.pending, applications: summary.data?.stores.applications, support: inbox.data?.reduce((a, x) => a + x.unread, 0) };

  return <Shell nav={NAV.map((n) => ({ href: n.href, icon: n.icon, label: t(`nav.${n.key}`), count: counts[n.key], exact: n.href === "/admin" }))}>{children}</Shell>;
}
