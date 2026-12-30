import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AboveKeyboard, type ApiError, apiUpload, fileUrl, Hint, Icon, Li, Sheet, T, useNum, useTheme } from "@zarify/app-kit";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Modal, Platform, Pressable, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { formatDate } from "@zarify/shared";
import { api } from "../lib/api";
import { type ChatMessage, type ChatSide, useUnread } from "../lib/chat";
import { errorText, useT } from "../lib/i18n";
import { shrinkPhoto } from "../lib/shrink-photo";
import { useAuth } from "../lib/state";

/**
 * A conversation: bubbles (own on the end side), and a box to write in unless `closedText` is set.
 * `post` is the endpoint to send to; `queryKey` is refetched after sending.
 */
export function ChatView({ messages, post, queryKey, closedText, empty }: {
  messages: ChatMessage[];
  post: string;
  queryKey: unknown[];
  closedText?: string;
  empty: string;
}) {
  const th = useTheme();
  const { t, start, rtl, locale } = useT();
  const end = rtl ? "left" : "right";
  const insets = useSafeAreaInsets();
  const me = useAuth((s) => s.user?.id);
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const list = useRef<FlatList<ChatMessage>>(null);
  const [picking, setPicking] = useState(false);
  const source = useRef<"camera" | "gallery" | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const [denied, setDenied] = useState(false);
  const send = useMutation({
    mutationFn: async ({ body, photo }: { body: string; photo?: ImagePicker.ImagePickerAsset }) => {
      const image = photo
        ? (await apiUpload<{ name: string }>("/chat/uploads", await shrinkPhoto(photo))).name
        : null;
      return api<ChatMessage>(post, { body: { body, image } });
    },
    onSuccess: () => {
      setText("");
      void qc.invalidateQueries({ queryKey });
      void qc.invalidateQueries({ queryKey: ["chat", "unread"] });
    },
  });
  useEffect(() => {
    const id = setTimeout(() => list.current?.scrollToEnd({ animated: false }), 50);
    return () => clearTimeout(id);
  }, [messages.length]);
  const time = (iso: string) => formatDate(iso, locale, { date: false });
  // A photo goes with whatever is typed as its caption.
  const pick = async (from: "camera" | "gallery") => {
    setDenied(false);
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 0.8, exif: false };
    if (from === "camera") {
      const p = await ImagePicker.requestCameraPermissionsAsync();
      if (!p.granted) return setDenied(true);
    }
    const r = from === "camera" ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    const photo = r.canceled ? undefined : r.assets[0];
    if (photo) send.mutate({ body: text.trim(), photo });
  };
  // The camera or the library opens once the sheet is gone: on an iPhone it would close together with the sheet.
  const choose = (from: "camera" | "gallery") => {
    source.current = from;
    setPicking(false);
  };
  const openSource = () => {
    const from = source.current;
    source.current = null;
    if (from) void pick(from);
  };
  const who: Record<ChatSide, string> = { customer: t("chat.customer"), courier: t("chat.courier"), support: t("chat.support") };

  return (
    <AboveKeyboard>
      <FlatList
        ref={list}
        data={messages}
        keyExtractor={(m) => m.id}
        contentContainerStyle={{ padding: 14, gap: 8, flexGrow: 1 }}
        ListEmptyComponent={<T muted style={{ textAlign: "center", marginTop: 40, paddingHorizontal: 30, lineHeight: 21 }}>{empty}</T>}
        renderItem={({ item: m }) => {
          const mine = m.senderId === me;
          return (
            <View style={{ alignSelf: mine ? "flex-end" : "flex-start", maxWidth: "82%" }}>
              {!mine ? <T muted size={12} style={{ marginBottom: 2, marginHorizontal: 6, textAlign: start }}>{who[m.side]}</T> : null}
              <View style={{ backgroundColor: mine ? th.primary : th.card, borderRadius: 16, paddingVertical: 8, paddingHorizontal: m.image ? 8 : 12 }}>
                {m.image ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={t("chat.photo")} onPress={() => setViewing(m.image)}>
                    <Image source={{ uri: fileUrl(m.image) }} contentFit="cover" style={{ width: 220, height: 220, borderRadius: 12 }} />
                  </Pressable>
                ) : null}
                {m.body ? <Text style={{ color: mine ? "#fff" : th.text, fontSize: 16, textAlign: start, marginTop: m.image ? 6 : 0, paddingHorizontal: m.image ? 4 : 0 }}>{m.body}</Text> : null}
                <Text style={{ color: mine ? "#fff" : th.muted, fontSize: 11, marginTop: 2, textAlign: end }}>{time(m.createdAt)}</Text>
              </View>
            </View>
          );
        }}
      />
      {send.error ? <Hint icon="warning-circle" tone="warn" style={{ marginHorizontal: 14 }}>{errorText(t, (send.error as ApiError).code)}</Hint> : null}
      {denied ? <Hint icon="camera" tone="warn" style={{ marginHorizontal: 14 }}>{t("chat.cameraDenied")}</Hint> : null}
      {closedText ? (
        <T muted style={{ textAlign: "center", padding: 14, paddingBottom: insets.bottom + 14 }}>{closedText}</T>
      ) : (
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8, padding: 10, paddingBottom: insets.bottom + 10, backgroundColor: th.card, borderTopWidth: 1, borderTopColor: th.line }}>
          <Pressable
            testID="chat-attach"
            accessibilityRole="button"
            accessibilityLabel={t("chat.attach")}
            disabled={send.isPending}
            // The web has no camera picker worth the name: go straight to choosing a file.
            onPress={() => (Platform.OS === "web" ? void pick("gallery") : setPicking(true))}
            style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: th.control }}
          >
            {send.isPending && send.variables?.photo ? <ActivityIndicator color={th.primary} /> : <Icon name="camera" size={22} color={th.text} />}
          </Pressable>
          <TextInput
            testID="chat-input"
            value={text}
            onChangeText={setText}
            placeholder={t("chat.placeholder")}
            placeholderTextColor={th.muted}
            accessibilityLabel={t("chat.placeholder")}
            multiline
            numberOfLines={1}
            maxLength={1000}
            style={{ flex: 1, minHeight: 44, maxHeight: 120, backgroundColor: th.control, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 11, fontSize: 16, lineHeight: 21, color: th.text, textAlign: start, outlineStyle: "solid", outlineWidth: 0 }}
          />
          <Pressable
            testID="chat-send"
            accessibilityRole="button"
            accessibilityLabel={t("chat.send")}
            disabled={!text.trim() || send.isPending}
            onPress={() => send.mutate({ body: text.trim() })}
            style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: text.trim() ? th.primary : th.control }}
          >
            <Icon name="paper-plane-right" weight="fill" size={20} color={text.trim() ? "#fff" : th.muted} />
          </Pressable>
        </View>
      )}
      <Sheet visible={picking} onClose={() => setPicking(false)} onClosed={openSource}>
        <View style={{ paddingHorizontal: 18, paddingBottom: 12 }}>
          <Li icon="camera" title={t("chat.camera")} onPress={() => choose("camera")} />
          <Li icon="image" title={t("chat.gallery")} onPress={() => choose("gallery")} last />
        </View>
      </Sheet>
      <Modal visible={!!viewing} transparent animationType="fade" onRequestClose={() => setViewing(null)}>
        <Pressable accessibilityRole="button" accessibilityLabel={t("chat.closePhoto")} onPress={() => setViewing(null)} style={{ flex: 1, backgroundColor: "rgba(0,0,0,.92)", justifyContent: "center", paddingTop: insets.top, paddingBottom: insets.bottom }}>
          {viewing ? <Image source={{ uri: fileUrl(viewing) }} contentFit="contain" style={{ width: "100%", height: "100%" }} /> : null}
        </Pressable>
      </Modal>
    </AboveKeyboard>
  );
}

/** A dot with the number of unread support replies, for the "Support" row. */
export function SupportBadge() {
  const th = useTheme();
  const num = useNum();
  const n = useUnread().data?.support ?? 0;
  if (!n) return null;
  return (
    <View style={{ minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: th.danger, alignItems: "center", justifyContent: "center" }}>
      <Text style={{ color: "#fff", fontSize: 12, fontWeight: "800" }}>{num(n)}</Text>
    </View>
  );
}
