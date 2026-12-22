import { View } from "react-native";
import { Btn, Hint, Sheet, T } from "@zarify/app-kit";
import { useT } from "../lib/i18n";

/** Asks once more before something that can't be taken back with one tap. */
export function ConfirmSheet({ visible, title, text, confirm, danger, busy, error, onConfirm, onClose }: {
  visible: boolean; title: string; text?: string; confirm: string; danger?: boolean; busy?: boolean; error?: string; onConfirm: () => void; onClose: () => void;
}) {
  const { t } = useT();
  return (
    <Sheet visible={visible} onClose={onClose}>
      <View style={{ paddingHorizontal: 18, paddingBottom: 12, gap: 10 }}>
        <T bold size={22}>{title}</T>
        {text ? <T muted style={{ lineHeight: 21, marginBottom: 4 }}>{text}</T> : null}
        {error ? <Hint icon="warning-circle" tone="warn">{error}</Hint> : null}
        <Btn kind={danger ? "danger" : "primary"} title={confirm} loading={busy} onPress={onConfirm} />
        <Btn kind="secondary" title={t("common.cancel")} disabled={busy} onPress={onClose} />
      </View>
    </Sheet>
  );
}
