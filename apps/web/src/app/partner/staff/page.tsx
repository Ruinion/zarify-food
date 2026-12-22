"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button, Card, Dialog, ErrorBox, Field, Loading } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { useCurrentStore } from "@/lib/partner";
import { useToast } from "@/lib/toast";
import type { StaffMember, StaffRole } from "@/lib/types";

const ROLES: StaffRole[] = ["owner", "manager", "cashier"];

export default function StaffPage() {
  const { t, error } = useI18n();
  const { user } = useAuth();
  const { store, profile } = useCurrentStore();
  const qc = useQueryClient();
  const toast = useToast();
  const isOwner = profile?.role === "owner";
  const key = ["partner", "staff", store.id];
  const staff = useQuery({ queryKey: key, queryFn: () => api<StaffMember[]>(`/partner/stores/${store.id}/staff`) });
  const invitesKey = ["partner", "staff-invites", store.id];
  const invites = useQuery({ queryKey: invitesKey, queryFn: () => api<{ userId: string; role: StaffRole; user: { phone: string } }[]>(`/partner/stores/${store.id}/staff-invites`), enabled: isOwner });
  const withdraw = useMutation({
    mutationFn: (userId: string) => api(`/partner/stores/${store.id}/staff-invites/${userId}`, { method: "DELETE" }),
    onSettled: () => qc.invalidateQueries({ queryKey: invitesKey }),
  });
  const [form, setForm] = useState({ phone: "+", name: "", role: "cashier" as StaffRole });
  const [removing, setRemoving] = useState<StaffMember | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: key });

  const add = useMutation({
    mutationFn: () => api<{ invited?: true }>(`/partner/stores/${store.id}/staff`, { body: { ...form, phone: form.phone.replace(/[\s()-]/g, ""), name: form.name.trim() } }),
    onSuccess: (r) => {
      refresh();
      qc.invalidateQueries({ queryKey: invitesKey });
      setForm({ phone: "+", name: "", role: "cashier" });
      toast(t(r.invited ? "partner.staff.invited" : "partner.staff.added"));
    },
  });
  const setRole = useMutation({
    mutationFn: (v: { userId: string; role: StaffRole }) => api(`/partner/stores/${store.id}/staff/${v.userId}`, { method: "PATCH", body: { role: v.role } }),
    onSuccess: () => toast(t("app.saved")),
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: (userId: string) => api(`/partner/stores/${store.id}/staff/${userId}`, { method: "DELETE" }),
    onSuccess: () => {
      refresh();
      setRemoving(null);
    },
  });

  return (
    <div className="stack" style={{ maxWidth: 760 }}>
      <div className="page-head">
        <h1>{t("partner.nav.staff")}</h1>
      </div>
      {!isOwner && <p className="muted" style={{ margin: 0 }}>{t("partner.staff.onlyOwner")}</p>}
      {setRole.error && <ErrorBox error={setRole.error} />}
      <Card>
        {staff.error ? (
          <ErrorBox error={staff.error} onRetry={() => staff.refetch()} />
        ) : !staff.data ? (
          <Loading />
        ) : (
          <ul className="list">
            {staff.data.map((m) => (
              <li key={m.userId}>
                <span className="grow">
                  {m.user.name || "—"} {m.userId === user?.id && <span className="muted small">({t("partner.staff.you")})</span>}
                  <div className="small muted ltr">{m.user.phone}</div>
                </span>
                {isOwner ? (
                  <select aria-label={`${m.user.name}: ${t("partner.staff.role")}`} value={m.role} disabled={setRole.isPending} onChange={(e) => setRole.mutate({ userId: m.userId, role: e.target.value as StaffRole })}>
                    {ROLES.map((r) => (
                      <option key={r} value={r}>
                        {t(`partner.roles.${r}`)}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="muted">{t(`partner.roles.${m.role}`)}</span>
                )}
                {isOwner && (
                  <Button variant="ghost" onClick={() => setRemoving(m)}>
                    {t("partner.staff.remove")}
                  </Button>
                )}
              </li>
            ))}
            {invites.data?.map((i) => (
              <li key={i.userId}>
                <span className="grow">
                  <span className="ltr">{i.user.phone}</span>
                  <div className="small muted">{t("partner.staff.waiting")}</div>
                </span>
                <span className="muted">{t(`partner.roles.${i.role}`)}</span>
                <Button variant="ghost" disabled={withdraw.isPending} onClick={() => withdraw.mutate(i.userId)}>
                  {t("partner.staff.withdraw")}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {isOwner && (
        <Card title={t("partner.staff.add")}>
          <p className="muted small" style={{ marginTop: 0 }}>{t("partner.staff.inviteHint")}</p>
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault();
              add.mutate();
            }}
          >
            <div className="form-row">
              <Field label={t("partner.staff.phone")}>
                <input type="tel" dir="ltr" required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </Field>
              <Field label={t("partner.staff.name")}>
                <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </Field>
            </div>
            <div className="row gap-8">
              <select aria-label={t("partner.staff.role")} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as StaffRole })}>
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {t(`partner.roles.${r}`)}
                  </option>
                ))}
              </select>
              <Button type="submit" busy={add.isPending}>
                {t("partner.staff.add")}
              </Button>
            </div>
            {add.error && <p className="form-error">{error(add.error)}</p>}
          </form>
        </Card>
      )}

      <Dialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        title={t("partner.staff.removeConfirm", { name: removing?.user.name || removing?.user.phone || "" })}
        footer={
          <>
            <Button variant="secondary" onClick={() => setRemoving(null)}>
              {t("app.cancel")}
            </Button>
            <Button variant="danger" busy={remove.isPending} onClick={() => removing && remove.mutate(removing.userId)}>
              {t("partner.staff.remove")}
            </Button>
          </>
        }
      >
        {remove.error && <p className="form-error">{error(remove.error)}</p>}
      </Dialog>
    </div>
  );
}
