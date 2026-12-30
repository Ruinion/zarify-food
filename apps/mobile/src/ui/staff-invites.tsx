import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { Btn, Card, Hint, IconText, Row, T } from "@zarify/app-kit";
import type { ApiError, User } from "../lib/api";
import { api } from "../lib/api";
import { errorText, useT } from "../lib/i18n";
import { useAuth, useSettings } from "../lib/state";

interface StaffInvite {
  storeId: string;
  role: "owner" | "manager" | "cashier";
  store: { name: string };
}

/** Invitations to work at a venue, waiting for an answer; nothing when there are none. */
export function StaffInvites() {
  const { t } = useT();
  const qc = useQueryClient();
  const role = useAuth((s) => s.user?.role);
  const invites = useQuery({ queryKey: ["staff-invites"], queryFn: () => api<StaffInvite[]>("/me/staff-invites"), enabled: role === "customer" || role === "store_staff" });
  const answer = useMutation({
    mutationFn: ({ storeId, yes }: { storeId: string; yes: boolean }): Promise<User | { ok: true }> =>
      yes ? api<User>(`/me/staff-invites/${storeId}/accept`, { method: "POST" }) : api<{ ok: true }>(`/me/staff-invites/${storeId}`, { method: "DELETE" }),
    onSettled: () => void qc.invalidateQueries({ queryKey: ["staff-invites"] }),
    onSuccess: async (res, { storeId }) => {
      if (!("role" in res)) return;
      // Now the venue's staff: open its section, at this venue.
      useAuth.getState().setUser(res);
      useSettings.getState().setPartnerStoreId(storeId);
      useSettings.getState().setCustomerMode(false);
      await qc.invalidateQueries({ queryKey: ["partner"] });
      router.replace("/partner");
    },
  });
  const busy = (storeId: string, yes: boolean) => answer.isPending && answer.variables.storeId === storeId && answer.variables.yes === yes;

  return (
    <>
      {invites.data?.map((i) => (
        <Card key={i.storeId} style={{ marginTop: 12 }}>
          <IconText icon="storefront" bold>{t("invites.title", { store: i.store.name })}</IconText>
          <T muted size={13} style={{ marginTop: 4 }}>{t(`invites.roles.${i.role}`)}</T>
          <Row gap={8} style={{ marginTop: 12 }}>
            <Btn size="sm" kind="secondary" title={t("invites.decline")} style={{ flex: 1 }} loading={busy(i.storeId, false)} onPress={() => answer.mutate({ storeId: i.storeId, yes: false })} />
            <Btn size="sm" title={t("invites.accept")} style={{ flex: 1 }} loading={busy(i.storeId, true)} onPress={() => answer.mutate({ storeId: i.storeId, yes: true })} />
          </Row>
          {answer.error && answer.variables.storeId === i.storeId ? <Hint icon="warning-circle" tone="warn" style={{ marginTop: 8 }}>{errorText(t, (answer.error as ApiError).code)}</Hint> : null}
        </Card>
      ))}
    </>
  );
}
