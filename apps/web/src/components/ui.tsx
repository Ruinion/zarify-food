"use client";

import Link from "next/link";
import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Icon } from "@zarify/icons/web";
import type { OrderStatus } from "@zarify/shared";
import { useI18n } from "@/lib/i18n";

type Variant = "primary" | "secondary" | "danger" | "ghost";

export function Button({ variant = "primary", busy, className = "", children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; busy?: boolean }) {
  return (
    <button {...rest} disabled={rest.disabled || busy} aria-busy={busy || undefined} className={`btn btn-${variant} ${className}`}>
      {children}
    </button>
  );
}

/** The top of a page: its title, the way back to the list it came from, a line about it, and its actions at the end. */
export function PageHead({ title, back, sub, children }: { title: ReactNode; back?: { href: string; label: string }; sub?: ReactNode; children?: ReactNode }) {
  return (
    <header className="page-head">
      <div className="page-title">
        {back && (
          <Link href={back.href} className="back-link">
            <Icon name="arrow-left" />
            {back.label}
          </Link>
        )}
        <h1>{title}</h1>
        {sub && <div className="muted">{sub}</div>}
      </div>
      {children}
    </header>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

export function Card({ title, actions, children, className = "" }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card ${className}`}>
      {(title || actions) && (
        <header className="card-head">
          {title && <h2>{title}</h2>}
          {actions && <div className="row gap-8">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

export function Badge({ tone = "neutral", children }: { tone?: "neutral" | "good" | "warn" | "bad" | "info"; children: ReactNode }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

const STATUS_TONE: Record<OrderStatus, "neutral" | "good" | "warn" | "bad" | "info"> = {
  awaiting_payment: "neutral", placed: "warn", cooking: "info", ready: "info", picked_up: "info",
  delivered: "good", failed_delivery: "bad", rejected: "bad", cancelled: "bad",
};
export function StatusBadge({ status }: { status: OrderStatus }) {
  const { t } = useI18n();
  return <Badge tone={STATUS_TONE[status]}>{t(`status.${status}`)}</Badge>;
}

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} className="switch" onClick={() => onChange(!checked)}>
      <span className="switch-knob" />
    </button>
  );
}

/** Modal dialog on the native <dialog> element (focus trap and Esc come for free). */
export function Dialog({ open, onClose, title, children, footer, className = "" }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} className={`dialog ${className}`} onClose={onClose} onClick={(e) => e.target === ref.current && onClose()}>
      {open && (
        <div className="dialog-body">
          <h2>{title}</h2>
          {children}
          {footer && <div className="dialog-foot">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}

export function Loading() {
  const { t } = useI18n();
  return <p className="muted pad">{t("app.loading")}</p>;
}

export function ErrorBox({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const { t, error: msg } = useI18n();
  return (
    <div className="error-box" role="alert">
      <span>{msg(error)}</span>
      {onRetry && (
        <Button variant="secondary" onClick={onRetry}>
          {t("app.retry")}
        </Button>
      )}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="muted pad center">{children}</p>;
}

/** Major-unit number input that reports minor units (all currencies use 2 decimals). */
export function MoneyInput({ value, onChange, ...rest }: { value: number | ""; onChange: (minor: number | "") => void; id?: string; required?: boolean; "aria-label"?: string }) {
  return (
    <input
      {...rest}
      type="number"
      inputMode="decimal"
      min={0}
      step="0.01"
      dir="ltr"
      value={value === "" ? "" : value / 100}
      onChange={(e) => onChange(e.target.value === "" ? "" : Math.round(Number(e.target.value) * 100))}
    />
  );
}
