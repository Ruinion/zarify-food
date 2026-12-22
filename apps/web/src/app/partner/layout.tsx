"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { Icon, type IconName } from "@zarify/icons/web";
import { LOCALES, LOCALE_NAMES, type Locale } from "@zarify/shared";
import { StaffInvites } from "@/components/staff-invites";
import { ErrorBox, Loading, Switch } from "@/components/ui";
import { DocsDue } from "@/components/venue";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { beep } from "@/lib/beep";
import { useI18n } from "@/lib/i18n";
import { CurrentStoreProvider, useCurrentStore, usePartnerSummary, useStoresQuery } from "@/lib/partner";
import { useToast } from "@/lib/toast";
import { Brand } from "@/components/brand";

export default function PartnerLayout({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { t } = useI18n();
  const router = useRouter();
  const allowed = user?.role === "store_staff" || user?.role === "admin";
  const stores = useStoresQuery(allowed);

  useEffect(() => {
    if (user !== undefined && !allowed) router.replace("/login");
  }, [user, allowed, router]);
  if (!allowed) return <Loading />;
  if (stores.error) return <ErrorBox error={stores.error} onRetry={() => stores.refetch()} />;
  if (!stores.data) return <Loading />;
  if (!stores.data.length)
    return (
      <main className="login">
        <StaffInvites />
        <div className="card">
          <h1>{t("partner.store.none")}</h1>
          <p className="muted">{t("partner.store.noneHint")}</p>
          <Link className="btn btn-secondary" href="/join">
            <Icon name="storefront" />
            {t("join.cta")}
          </Link>
        </div>
      </main>
    );
  return (
    <CurrentStoreProvider stores={stores.data}>
      <Shell>{children}</Shell>
    </CurrentStoreProvider>
  );
}

function Shell({ children }: { children: ReactNode }) {
  const { user, signOut } = useAuth();
  const { t, locale, setLocale, num } = useI18n();
  const { stores, store, setStoreId, canManage } = useCurrentStore();
  const path = usePathname();
  const qc = useQueryClient();
  const toast = useToast();
  const summary = usePartnerSummary(store.id);
  const isOpen = summary.data?.isOpen ?? store.isOpen;
  const approved = store.verification === "approved";
  const router = useRouter();

  // A venue still being checked has no orders yet: its application comes first.
  useEffect(() => {
    if (!approved && path === "/partner") router.replace("/partner/application");
  }, [approved, path, router]);

  // New order: sound (if allowed), a toast and the count in the tab title.
  const lastNew = useRef<number | null>(null);
  const newCount = summary.data?.counts.new;
  useEffect(() => {
    if (newCount == null) return;
    if (lastNew.current != null && newCount > lastNew.current) {
      beep();
      toast(`${t("partner.orders.columns.new")}: ${num(newCount)}`);
    }
    lastNew.current = newCount;
    document.title = newCount ? `(${newCount}) ${store.name}` : store.name;
  }, [newCount, store.name, t, toast, num]);
  useEffect(() => {
    lastNew.current = null;
  }, [store.id]);

  const setOpen = useMutation({
    mutationFn: (v: boolean) => api(`/partner/stores/${store.id}/open`, { body: { isOpen: v } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["partner"] }),
  });

  const nav: { href: string; label: string; icon: IconName; count?: number }[] = approved
    ? [
        { href: "/partner", label: t("partner.nav.orders"), icon: "receipt", count: summary.data ? summary.data.counts.new : 0 },
        { href: "/partner/menu", label: t("partner.nav.menu"), icon: "fork-knife" },
        { href: "/partner/hours", label: t("partner.nav.hours"), icon: "clock" },
        { href: "/partner/staff", label: t("partner.nav.staff"), icon: "users-three" },
        ...(store.deliveryMode === "own" ? [{ href: "/partner/couriers", label: t("partner.nav.couriers"), icon: "moped" as const }] : []),
        ...(canManage ? [{ href: "/partner/reports", label: t("partner.nav.reports"), icon: "chart-bar" as const }] : []),
        { href: "/partner/application", label: t("partner.nav.documents"), icon: "seal-check" as const, count: summary.data?.documentsDue.length ?? 0 },
      ]
    : [
        { href: "/partner/application", label: t("partner.nav.application"), icon: "seal-check" },
        { href: "/partner/menu", label: t("partner.nav.menu"), icon: "fork-knife" },
        { href: "/partner/hours", label: t("partner.nav.hours"), icon: "clock" },
        { href: "/partner/staff", label: t("partner.nav.staff"), icon: "users-three" },
      ];

  return (
    <div className="shell">
      <nav className="side" aria-label="Shaeen Adolt">
        <Brand className="brand" />
        {stores.length > 1 ? (
          <select className="side-store" aria-label={t("partner.store.choose")} value={store.id} onChange={(e) => setStoreId(e.target.value)}>
            {stores.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        ) : (
          <div className="side-store">{store.name}</div>
        )}
        {approved ? (
          <div className={`side-open ${isOpen ? "" : "closed"}`}>
            <span className="grow">
              {isOpen ? t("partner.store.open") : t("partner.store.closed")}
              {!isOpen && <div className="small">{t("partner.store.closedHint")}</div>}
            </span>
            <Switch label={t("partner.store.open")} checked={isOpen} disabled={setOpen.isPending} onChange={(v) => setOpen.mutate(v)} />
          </div>
        ) : (
          <div className="side-open checking">
            <span className="grow">
              {t(`venue.status.${store.verification}`)}
              <div className="small">{t("partner.store.notVerified")}</div>
            </span>
          </div>
        )}
        {nav.map((n) => {
          const current = n.href === "/partner" ? path === "/partner" : path.startsWith(n.href);
          return (
            <Link key={n.href} href={n.href} aria-current={current ? "page" : undefined}>
              <span className="nav-label">
                <Icon name={n.icon} weight={current ? "fill" : "regular"} size="1.25em" />
                {n.label}
              </span>
              {!!n.count && <span className="count num">{num(n.count)}</span>}
            </Link>
          );
        })}
        <div className="side-foot">
          <span className="ltr" style={{ opacity: 0.7 }}>
            {user?.name || user?.phone}
          </span>
          {user?.role === "admin" && <Link href="/admin">{t("app.adminPanel")}</Link>}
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
      <main className="main">
        {approved && !path.startsWith("/partner/application") && <DocsDue due={summary.data?.documentsDue ?? []} link />}
        <StaffInvites />
        {children}
      </main>
    </div>
  );
}
