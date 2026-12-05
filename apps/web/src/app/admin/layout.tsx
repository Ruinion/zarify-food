"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { LOCALES, LOCALE_NAMES, type Locale } from "@zarify/shared";
import { Loading } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { useInbox, useSummary } from "@/lib/queries";

const NAV = [
  { href: "/admin", key: "dashboard" },
  { href: "/admin/orders", key: "orders" },
  { href: "/admin/couriers", key: "couriers" },
  { href: "/admin/map", key: "map" },
  { href: "/admin/stores", key: "stores" },
  { href: "/admin/partners", key: "partners" },
  { href: "/admin/cities", key: "cities" },
  { href: "/admin/users", key: "users" },
  { href: "/admin/promos", key: "promos" },
  { href: "/admin/support", key: "support" },
  { href: "/admin/audit", key: "audit" },
] as const;

export default function AdminLayout({ children }: { children: ReactNode }) {
  const { user, signOut } = useAuth();
  const { t, locale, setLocale } = useI18n();
  const path = usePathname();
  const router = useRouter();
  const isAdmin = user?.role === "admin";
  const summary = useSummary(isAdmin);
  const inbox = useInbox(isAdmin);

  useEffect(() => {
    if (user !== undefined && !isAdmin) router.replace(user?.role === "store_staff" ? "/partner" : "/login");
  }, [user, isAdmin, router]);
  if (!isAdmin) return <Loading />;

  const activeCount = Object.values(summary.data?.active ?? {}).reduce((a, b) => a + (b ?? 0), 0);
  const counts: Partial<Record<(typeof NAV)[number]["key"], number>> = { orders: activeCount, couriers: summary.data?.couriers.pending, support: inbox.data?.reduce((a, x) => a + x.unread, 0) };

  return (
    <div className="shell">
      <nav className="side" aria-label="Zarify">
        <div className="brand">
          Zarify<span>.</span>
        </div>
        {NAV.map((n) => {
          const current = n.href === "/admin" ? path === "/admin" : path.startsWith(n.href);
          return (
            <Link key={n.href} href={n.href} aria-current={current ? "page" : undefined}>
              {t(`nav.${n.key}`)}
              {!!counts[n.key] && <span className="count num">{counts[n.key]}</span>}
            </Link>
          );
        })}
        <div className="side-foot">
          <span className="ltr" style={{ opacity: 0.7 }}>
            {user.name || user.phone}
          </span>
          <select aria-label={t("app.language")} value={locale} onChange={(e) => setLocale(e.target.value as Locale)}>
            {LOCALES.map((l) => (
              <option key={l} value={l}>
                {LOCALE_NAMES[l]}
              </option>
            ))}
          </select>
          <button type="button" onClick={signOut}>
            {t("nav.logout")}
          </button>
        </div>
      </nav>
      <main className="main">{children}</main>
    </div>
  );
}
