import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type ApiError, Bar, Btn, IconBtn, LoadError, Loading, Sheet, T, useNum, useTheme } from "@zarify/app-kit";
import { pollMs } from "@zarify/shared";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { api } from "../../lib/api";
import type { OrderChat } from "../../lib/chat";
import { errorText, useT } from "../../lib/i18n";
import { ChatView } from "../../ui/chat";

/** Order chat: the customer and the courier (admins can answer as support). */
export default function OrderChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useT();
  const [reporting, setReporting] = useState(false);
  const key = ["chat", "order", id];
  const q = useQuery({ queryKey: key, queryFn: () => api<OrderChat>(`/orders/${id}/chat`), refetchInterval: () => pollMs(10_000) });
  const title = q.data?.side === "courier" ? t("chat.withCustomer") : t("chat.withCourier");
  return (
    <View style={{ flex: 1 }}>
      <Bar title={title} right={q.data?.number ? <IconBtn icon="warning-circle" label={t("chat.report")} onPress={() => setReporting(true)} /> : undefined} />
      {q.isLoading ? <Loading /> : !q.data ? <LoadError busy={q.isFetching} onRetry={() => void q.refetch()} /> : (
        <ChatView messages={q.data.messages} post={`/orders/${id}/chat`} queryKey={key} closedText={q.data.open ? undefined : t("chat.closed")} empty={t("chat.empty")} />
      )}
      {q.data?.number ? <ReportSheet number={q.data.number} visible={reporting} onClose={() => setReporting(false)} /> : null}
    </View>
  );
}

/**
 * Reporting the other person, which App Review asks of apps where people write to each other (guideline 1.2):
 * a message to support with the order's number. Admins read the order's chat and can block either person.
 */
function ReportSheet({ number, visible, onClose }: { number: number; visible: boolean; onClose: () => void }) {
  const th = useTheme();
  const num = useNum();
  const { t } = useT();
  const qc = useQueryClient();
  const send = useMutation({
    mutationFn: () => api("/me/support", { body: { body: t("chat.reportBody", { n: num(number) }) } }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["chat", "support"] });
      onClose();
      router.push("/support/chat");
    },
  });
  return (
    <Sheet visible={visible} onClose={onClose}>
      <View style={{ paddingHorizontal: 18, paddingBottom: 16, gap: 12 }}>
        <T bold size={22}>{t("chat.reportTitle")}</T>
        <T>{t("chat.reportText")}</T>
        {send.error ? <T style={{ color: th.danger }}>{errorText(t, (send.error as ApiError).code)}</T> : null}
        <Btn kind="danger" title={t("chat.reportSend")} loading={send.isPending} onPress={() => send.mutate()} />
        <Btn kind="secondary" title={t("common.cancel")} disabled={send.isPending} onPress={onClose} />
      </View>
    </Sheet>
  );
}
