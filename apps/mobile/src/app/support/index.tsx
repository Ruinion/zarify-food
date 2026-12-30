import { Bar, Btn, Card, Icon, IconText, T, useTheme } from "@zarify/app-kit";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useUnread } from "../../lib/chat";
import { useT } from "../../lib/i18n";
import { useAuth } from "../../lib/state";

const FAQ = ["pay", "change", "late", "wrong", "cancel", "schedule", "courier"] as const;

/** Answers to common questions, and a chat with Shaeen Adolt support. */
export default function Support() {
  const th = useTheme();
  const { t, start } = useT();
  const insets = useSafeAreaInsets();
  const signedIn = !!useAuth((s) => s.token);
  const unread = useUnread().data?.support ?? 0;
  const [open, setOpen] = useState<string | null>(null);
  return (
    <View style={{ flex: 1 }}>
      <Bar title={t("support.title")} />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 30 }}>
        <Card style={{ marginTop: 12 }}>
          <IconText icon="chat-circle-dots" bold size={17}>{t("support.chatTitle")}</IconText>
          <T muted style={{ marginTop: 4, lineHeight: 21 }}>{t("support.chatHint")}</T>
          <Btn
            style={{ marginTop: 12 }}
            title={unread ? `${t("support.write")} · ${unread}` : t("support.write")}
            onPress={() => router.push(signedIn ? "/support/chat" : "/login")}
          />
        </Card>
        <T bold size={18} style={{ marginHorizontal: 16, marginTop: 10, marginBottom: 4 }}>{t("support.faq")}</T>
        <Card list>
          {FAQ.map((k, i) => (
            <Pressable key={k} onPress={() => setOpen(open === k ? null : k)} accessibilityRole="button" aria-expanded={open === k}
              style={{ paddingVertical: 14, borderBottomWidth: i === FAQ.length - 1 ? 0 : 1, borderBottomColor: th.line }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <T bold style={{ flex: 1, textAlign: start }}>{t(`support.q.${k}`)}</T>
                <Icon name={open === k ? "caret-down" : "caret-right"} size={18} color={th.muted} />
              </View>
              {open === k ? <T style={{ marginTop: 6, lineHeight: 21, textAlign: start }}>{t(`support.a.${k}`)}</T> : null}
            </Pressable>
          ))}
        </Card>
      </ScrollView>
    </View>
  );
}
