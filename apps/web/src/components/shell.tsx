"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Icon, type IconName } from "@zarify/icons/web";
import { LOCALES, LOCALE_NAMES, type Locale } from "@zarify/shared";
import { Brand } from "@/components/brand";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";

export interface NavItem {
  href: string;
  label: string;
  icon: IconName;
  count?: number;
  /** Current only on its own page, not on the pages below it. */
  exact?: boolean;
}

/**
 * The frame of the admin panel and the venue panel: sections at the side, the page next to them. On a phone or a
 * narrow window the sections fold into a bar at the top; `status` (the venue and whether it is open) always shows.
 */
export function Shell({ nav, status, footLinks, children }: { nav: NavItem[]; status?: ReactNode; footLinks?: ReactNode; children: ReactNode }) {
  const { user, signOut } = useAuth();
  const { t, num, locale, setLocale } = useI18n();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  const waiting = nav.reduce((a, n) => a + (n.count ?? 0), 0);

  return (
    <div className="shell">
      <nav className="side" aria-label="Shaeen Adolt">
        <div className="side-top">
          <Brand className="brand" />
          <button type="button" className="side-toggle" aria-expanded={open} aria-controls="side-links" aria-label={t("nav.sections")} onClick={() => setOpen(!open)}>
            {!open && waiting > 0 && <span className="count num">{num(waiting)}</span>}
            <Icon name={open ? "x" : "list"} size="1.6em" />
          </button>
        </div>
        {status}
        <div id="side-links" className={`side-links ${open ? "open" : ""}`}>
          {nav.map((n) => {
            const current = n.exact ? path === n.href : path.startsWith(n.href);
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
            <span className="ltr">{user?.name || user?.phone}</span>
            {footLinks}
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
        </div>
      </nav>
      <main className="main">{children}</main>
    </div>
  );
}
