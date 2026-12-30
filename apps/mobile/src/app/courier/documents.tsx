import { formatDate } from "@zarify/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiError, apiUpload, Bar, Btn, Card, Hint, Icon, LoadError, Loading, Row, T, useTheme } from "@zarify/app-kit";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { Platform, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { type CourierDocument, type CourierDocuments, type DocKind } from "../../lib/courier";
import { errorText, useT } from "../../lib/i18n";
import { shrinkPhoto } from "../../lib/shrink-photo";

/**
 * The courier photographs the documents their vehicle needs (ID, a selfie, and for motor vehicles the licence
 * and registration). An admin checks each one; a Shaeen Adolt courier is approved once all are approved.
 */
export default function Documents() {
  const { t } = useT();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  // Photo links work for 15 minutes: fetch fresh ones before that.
  const q = useQuery({ queryKey: ["courier", "documents"], queryFn: () => api<CourierDocuments>("/courier/documents"), refetchInterval: 10 * 60_000 });
  const d = q.data;
  const have = new Map((d?.documents ?? []).map((x) => [x.kind, x]));
  const done = d && !d.missing.length;
  const waiting = d && d.documents.some((x) => x.status === "pending");

  return (
    <View style={{ flex: 1 }}>
      <Bar title={t("courier.docs.title")} />
      {q.isLoading ? (
        <Loading />
      ) : !d ? (
        <LoadError title={errorText(t, (q.error as ApiError | null)?.code ?? "network")} busy={q.isFetching} onRetry={() => void q.refetch()} />
      ) : (
        <ScrollView
          refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} />}
          contentContainerStyle={{ paddingTop: 12, paddingBottom: insets.bottom + 24 }}
        >
          <Hint icon={done ? "seal-check" : "identification-card"} style={{ marginHorizontal: 16, marginBottom: 4 }}>
            {done ? t("courier.docs.allApproved") : waiting ? t("courier.docs.waiting") : t("courier.docs.hint")}
          </Hint>
          {d.required.map((k) => (
            <DocCard key={k} kind={k} doc={have.get(k) ?? null} onDone={() => void qc.invalidateQueries({ queryKey: ["courier"] })} />
          ))}
          <T muted size={12} style={{ marginHorizontal: 20, marginTop: 4, lineHeight: 17 }}>{t("courier.docs.privacy")}</T>
        </ScrollView>
      )}
    </View>
  );
}

function DocCard({ kind, doc, onDone }: { kind: DocKind; doc: CourierDocument | null; onDone: () => void }) {
  const th = useTheme();
  const { t, locale } = useT();
  const [denied, setDenied] = useState(false);
  const upload = useMutation({
    mutationFn: async (a: ImagePicker.ImagePickerAsset) => apiUpload(`/courier/documents/${kind}`, await shrinkPhoto(a)),
    onSuccess: onDone,
  });
  const expired = !!doc?.expiresAt && new Date(doc.expiresAt).getTime() <= Date.now();
  const pick = async (from: "camera" | "gallery") => {
    setDenied(false);
    const opts: ImagePicker.ImagePickerOptions = {
      mediaTypes: ["images"],
      quality: 0.8,
      exif: false,
      ...(kind === "selfie" ? { cameraType: ImagePicker.CameraType.front } : {}),
    };
    if (from === "camera") {
      const p = await ImagePicker.requestCameraPermissionsAsync();
      if (!p.granted) return setDenied(true);
    }
    const r = from === "camera" ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (!r.canceled && r.assets[0]) upload.mutate(r.assets[0]);
  };
  const status = !doc
    ? { text: t("courier.docs.statuses.missing"), color: th.muted, icon: "camera" as const }
    : expired
      ? { text: t("courier.docs.statuses.expired"), color: th.danger, icon: "warning-circle" as const }
      : doc.status === "approved"
        ? { text: t("courier.docs.statuses.approved"), color: th.success, icon: "check-circle" as const }
        : doc.status === "rejected"
          ? { text: t("courier.docs.statuses.rejected"), color: th.danger, icon: "warning-circle" as const }
          : { text: t("courier.docs.statuses.pending"), color: th.primary, icon: "hourglass-medium" as const };
  // An approved, valid document needs nothing more; a new photo would send it back for review.
  const canSend = !doc || doc.status !== "approved" || expired;

  return (
    <Card>
      <Row style={{ alignItems: "flex-start" }}>
        {doc ? (
          <Image source={{ uri: doc.url }} contentFit="cover" accessibilityLabel={t(`courier.docs.kinds.${kind}`)} style={{ width: 84, height: 64, borderRadius: 12, backgroundColor: th.background }} />
        ) : (
          <View style={{ width: 84, height: 64, borderRadius: 12, backgroundColor: th.background, alignItems: "center", justifyContent: "center" }}>
            <Icon name={kind === "selfie" ? "user" : "identification-card"} size={28} color={th.muted} />
          </View>
        )}
        <View style={{ flex: 1 }}>
          <T bold size={16}>{t(`courier.docs.kinds.${kind}`)}</T>
          <T muted size={13} style={{ marginTop: 2, lineHeight: 18 }}>{t(`courier.docs.how.${kind}`)}</T>
          <Row gap={5} style={{ marginTop: 6 }}>
            <Icon name={status.icon} size={15} color={status.color} />
            <T bold size={13} style={{ color: status.color }}>{status.text}</T>
          </Row>
          {doc?.expiresAt && !expired ? <T muted size={12}>{t("courier.docs.until", { date: formatDate(doc.expiresAt, locale, { time: false }) })}</T> : null}
        </View>
      </Row>
      {doc?.status === "rejected" && doc.rejectReason ? (
        <Hint icon="note-pencil" tone="warn" style={{ marginTop: 10, marginHorizontal: 0 }}>{t("courier.docs.reason", { reason: doc.rejectReason })}</Hint>
      ) : null}
      {denied ? <Hint icon="camera" tone="warn" style={{ marginTop: 10, marginHorizontal: 0 }}>{t("chat.cameraDenied")}</Hint> : null}
      {upload.error ? <Hint icon="warning-circle" tone="warn" style={{ marginTop: 10, marginHorizontal: 0 }}>{errorText(t, (upload.error as ApiError).code)}</Hint> : null}
      {canSend ? (
        <Row gap={8} style={{ marginTop: 12 }}>
          {Platform.OS !== "web" ? (
            <Btn icon="camera" title={doc ? t("courier.docs.retake") : t("courier.docs.take")} style={{ flex: 1 }} loading={upload.isPending} onPress={() => void pick("camera")} />
          ) : null}
          {kind !== "selfie" || Platform.OS === "web" ? (
            <Btn kind="secondary" icon="image" title={t("courier.docs.choose")} style={{ flex: 1 }} disabled={upload.isPending} loading={Platform.OS === "web" && upload.isPending} onPress={() => void pick("gallery")} />
          ) : null}
        </Row>
      ) : null}
    </Card>
  );
}
