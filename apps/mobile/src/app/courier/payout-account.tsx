import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiError, Bar, Btn, Card, Chip, Hint, Row, T, useTheme } from "@zarify/app-kit";
import type { PayoutAccount } from "@zarify/shared";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Payouts } from "../../lib/courier";
import { errorText, useT } from "../../lib/i18n";

const ACCOUNT = /^[A-Z0-9]{6,34}$/;
const BANK_CODE = /^([A-Z0-9]{3,11})?$/;
const PHONE = /^\+[1-9]\d{7,14}$/;
const squash = (v: string) => v.replace(/[\s-]/g, "").toUpperCase();

/**
 * Where Shaeen Adolt sends a courier's transfers: a bank account (number or IBAN, and the bank's code where the country
 * uses one) or a phone number a bank or wallet pays to. Requests already made keep the details they were made with.
 */
export default function PayoutAccountScreen() {
  const { t, start } = useT();
  const th = useTheme();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["courier", "payouts"], queryFn: () => api<Payouts>("/courier/payouts") });
  const [kind, setKind] = useState<PayoutAccount["kind"]>("bank");
  const [holder, setHolder] = useState("");
  const [bank, setBank] = useState("");
  const [account, setAccount] = useState("");
  const [bankCode, setBankCode] = useState("");
  const [phone, setPhone] = useState("");
  const [filled, setFilled] = useState(false);
  useEffect(() => {
    const a = q.data?.account;
    if (filled || !q.data) return;
    setFilled(true);
    if (!a) return;
    setKind(a.kind);
    setHolder(a.holder);
    setBank(a.bank);
    if (a.kind === "bank") {
      setAccount(a.account);
      setBankCode(a.bankCode);
    } else setPhone(a.phone);
  }, [q.data, filled]);

  const body: PayoutAccount =
    kind === "bank"
      ? { kind, holder: holder.trim(), bank: bank.trim(), account: squash(account), bankCode: squash(bankCode) }
      : { kind, holder: holder.trim(), bank: bank.trim(), phone: phone.replace(/[\s()-]/g, "") };
  const ok =
    body.holder.length >= 2 && body.bank.length >= 2 && (body.kind === "bank" ? ACCOUNT.test(body.account) && BANK_CODE.test(body.bankCode) : PHONE.test(body.phone));
  const touched = kind === "bank" ? account.length > 0 : phone.length > 0;
  const save = useMutation({
    mutationFn: () => api("/courier/payout-account", { method: "PUT", body }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["courier", "payouts"] });
      router.back();
    },
  });

  const field = (label: string, value: string, set: (v: string) => void, opts: { testID: string; max: number; keyboard?: "default" | "phone-pad"; caps?: "none" | "characters" | "words"; hint?: string }) => (
    <View style={{ marginTop: 10 }}>
      <View style={{ backgroundColor: th.background, borderRadius: 14, paddingVertical: 8, paddingHorizontal: 14 }}>
        <T muted size={12}>{label}</T>
        <TextInput
          testID={opts.testID}
          value={value}
          onChangeText={set}
          maxLength={opts.max}
          keyboardType={opts.keyboard ?? "default"}
          autoCapitalize={opts.caps ?? "none"}
          autoCorrect={false}
          style={{ fontSize: 16, color: th.text, paddingVertical: 2, textAlign: start }}
        />
      </View>
      {opts.hint ? <T muted size={12} style={{ marginTop: 4, marginHorizontal: 4 }}>{opts.hint}</T> : null}
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <Bar title={t("courier.earnings.accountForm.title")} />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 30 }} keyboardShouldPersistTaps="handled">
        <T style={{ marginHorizontal: 16, marginTop: 4 }}>{t("courier.earnings.accountForm.lead")}</T>
        <Card style={{ marginTop: 14 }}>
          <Row gap={8} style={{ flexWrap: "wrap" }}>
            <Chip icon="credit-card" label={t("courier.earnings.accountForm.kindBank")} on={kind === "bank"} onPress={() => setKind("bank")} />
            <Chip icon="phone" label={t("courier.earnings.accountForm.kindPhone")} on={kind === "phone"} onPress={() => setKind("phone")} />
          </Row>
          {field(t("courier.earnings.accountForm.holder"), holder, setHolder, { testID: "payout-holder", max: 100, caps: "words" })}
          {field(kind === "bank" ? t("courier.earnings.accountForm.bank") : t("courier.earnings.accountForm.bankPhone"), bank, setBank, { testID: "payout-bank", max: 80, caps: "words" })}
          {kind === "bank" ? (
            <>
              {field(t("courier.earnings.accountForm.account"), account, setAccount, { testID: "payout-number", max: 42, caps: "characters" })}
              {field(t("courier.earnings.accountForm.bankCode"), bankCode, setBankCode, { testID: "payout-bank-code", max: 14, caps: "characters" })}
            </>
          ) : (
            field(t("courier.earnings.accountForm.phone"), phone, setPhone, { testID: "payout-phone", max: 20, keyboard: "phone-pad", hint: t("courier.earnings.accountForm.phoneHint") })
          )}
        </Card>
        {touched && !ok ? <Hint icon="warning-circle" tone="warn" style={{ marginHorizontal: 16 }}>{t("courier.earnings.accountForm.invalid")}</Hint> : null}
        {q.data?.requests.some((r) => r.status === "requested" || r.status === "sending") ? <Hint style={{ marginHorizontal: 16 }}>{t("courier.earnings.accountForm.note")}</Hint> : null}
        {save.error ? <Hint icon="warning-circle" tone="warn" style={{ margin: 16, marginBottom: 0 }}>{errorText(t, (save.error as ApiError).code)}</Hint> : null}
        <Btn title={t("courier.earnings.accountForm.save")} disabled={!ok} loading={save.isPending} style={{ margin: 16 }} onPress={() => save.mutate()} />
      </ScrollView>
    </View>
  );
}
