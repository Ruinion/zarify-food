import { useQuery } from "@tanstack/react-query";
import { Bar, Empty, Loading } from "@zarify/app-kit";
import { pollMs } from "@zarify/shared";
import { useLocalSearchParams } from "expo-router";
import { View } from "react-native";
import { api } from "../../lib/api";
import type { OrderChat } from "../../lib/chat";
import { useT } from "../../lib/i18n";
import { ChatView } from "../../ui/chat";

/** Order chat: the customer and the courier (admins can answer as support). */
export default function OrderChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useT();
  const key = ["chat", "order", id];
  const q = useQuery({ queryKey: key, queryFn: () => api<OrderChat>(`/orders/${id}/chat`), refetchInterval: () => pollMs(10_000) });
  const title = q.data?.side === "courier" ? t("chat.withCustomer") : t("chat.withCourier");
  return (
    <View style={{ flex: 1 }}>
      <Bar title={title} />
      {q.isLoading ? <Loading /> : !q.data ? <Empty icon="warning-circle" title={t("common.error")} /> : (
        <ChatView messages={q.data.messages} post={`/orders/${id}/chat`} queryKey={key} closedText={q.data.open ? undefined : t("chat.closed")} empty={t("chat.empty")} />
      )}
    </View>
  );
}
