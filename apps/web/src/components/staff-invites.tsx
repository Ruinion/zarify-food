"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Card } from "@/components/ui";
import { api, tokenStore } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { STORE_KEY } from "@/lib/partner";
import type { StaffRole, User } from "@/lib/types";

export interface StaffInvite {
  storeId: string;
  role: StaffRole;
  store: { name: string };
}

/** Invitations to work at a venue, for the signed-in person (not for admins, who see every venue). */
export function useStaffInvites() {
  const { user } = useAuth();
  return useQuery({ queryKey: ["staff-invites"], queryFn: () => api<StaffInvite[]>("/me/staff-invites"), enabled: user?.role === "customer" || user?.role === "store_staff" });
}

/** The invitations waiting for an answer; nothing when there are none. */
export function StaffInvites() {
  const { t, error } = useI18n();
  const { signIn } = useAuth();
  const qc = useQueryClient();
  const invites = useStaffInvites();
  const answer = useMutation({
    mutationFn: ({ storeId, yes }: { storeId: string; yes: boolean }): Promise<User | { ok: true }> =>
      yes ? api<User>(`/me/staff-invites/${storeId}/accept`, { method: "POST" }) : api<{ ok: true }>(`/me/staff-invites/${storeId}`, { method: "DELETE" }),
    onSettled: () => qc.invalidateQueries({ queryKey: ["staff-invites"] }),
    onSuccess: async (res, { storeId }) => {
      if (!("role" in res)) return;
      window.localStorage.setItem(STORE_KEY, storeId);
      await qc.invalidateQueries({ queryKey: ["partner"] });
      signIn(tokenStore.get()!, res);
    },
  });
  return (
    <>
      {invites.data?.map((i) => (
        <Card key={i.storeId} title={t("invites.title", { store: i.store.name })}>
          <p className="muted" style={{ marginTop: 0 }}>{t(`partner.roles.${i.role}`)}</p>
          <div className="row gap-8">
            <Button busy={answer.isPending && answer.variables.yes} disabled={answer.isPending} onClick={() => answer.mutate({ storeId: i.storeId, yes: true })}>
              {t("invites.accept")}
            </Button>
            <Button variant="secondary" disabled={answer.isPending} onClick={() => answer.mutate({ storeId: i.storeId, yes: false })}>
              {t("invites.decline")}
            </Button>
          </div>
          {answer.error && answer.variables.storeId === i.storeId && <p className="form-error">{error(answer.error)}</p>}
        </Card>
      ))}
    </>
  );
}
