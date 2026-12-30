import { useQuery } from "@tanstack/react-query";
import { Bar, LoadError, Loading } from "@zarify/app-kit";
import { pollMs } from "@zarify/shared";
import { View } from "react-native";
import { api } from "../../lib/api";
import type { ChatMessage } from "../../lib/chat";
import { useT } from "../../lib/i18n";
import { ChatView } from "../../ui/chat";

export default function SupportChat() {
  const { t } = useT();
  const key = ["chat", "support"];
  const q = useQuery({ queryKey: key, queryFn: () => api<{ messages: ChatMessage[] }>("/me/support"), refetchInterval: () => pollMs(15_000) });
  return (
    <View style={{ flex: 1 }}>
      <Bar title={t("chat.support")} />
      {q.isLoading ? <Loading /> : !q.data ? <LoadError busy={q.isFetching} onRetry={() => void q.refetch()} /> : (
        <ChatView messages={q.data.messages} post="/me/support" queryKey={key} empty={t("chat.supportEmpty")} />
      )}
    </View>
  );
}
