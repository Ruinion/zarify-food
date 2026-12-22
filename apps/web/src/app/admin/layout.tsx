"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { Icon, type IconName } from "@zarify/icons/web";
import { LOCALES, LOCALE_NAMES, type Locale } from "@zarify/shared";
import { Loading } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { useInbox, useSummary } from "@/lib/queries";
import { Brand } from "@/components/brand";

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
  const counts: Partial<Record<(typeof NAV)[number]["key"], number>> = { orders: activeCount, couriers: summary.data?.couriers.pending, applications: summary.data?.stores.applications, support: inbox.data?.reduce((a, x) => a + x.unread, 0) };

  return (
    <div className="shell">
      <nav className="side" aria-label="Shaeen Adolt">
        <Brand className="brand" />
        {NAV.map((n) => {
          const current = n.href === "/admin" ? path === "/admin" : path.startsWith(n.href);
          return (
            <Link key={n.href} href={n.href} aria-current={current ? "page" : undefined}>
              <span className="nav-label">
                <Icon name={n.icon} weight={current ? "fill" : "regular"} size="1.25em" />
                {t(`nav.${n.key}`)}
              </span>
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
          <button type="button" className="nav-label" onClick={signOut}>
            <Icon name="sign-out" />
            {t("nav.logout")}
          </button>
        </div>
      </nav>
      <main className="main">{children}</main>
    </div>
  );
}
