import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, type TextInputInstance, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { latinDigits, normalizePhone } from "@zarify/shared";
import { api, ApiError, type User } from "../lib/api";
import { useCodeDelivery } from "../lib/code-delivery";
import { errorText, ltr, useT } from "../lib/i18n";
import { homeFor, useAuth, useSettings } from "../lib/state";
import { Bar, Btn, Hint, Logo, Opt, Row, T, useNum, useTheme } from "@zarify/app-kit";

/** Country codes offered at sign-in: Uzbekistan, Russia and Kazakhstan, Afghanistan, Tajikistan, Turkey. */
const CODES = ["+998", "+7", "+93", "+992", "+90"];

/** Where the code went, as the API says (the provider picks Telegram, WhatsApp, Viber or SMS). */
const VIA = { telegram: "login.viaTelegram", whatsapp: "login.viaWhatsapp", viber: "login.viaViber", sms: "login.viaSms", rcs: "login.viaSms" } as const;
const PLATFORM = Platform.OS === "ios" || Platform.OS === "android" ? Platform.OS : "web";

export default function Login() {
  const th = useTheme();
  const { t, start, locale } = useT();
  const num = useNum();
  const insets = useSafeAreaInsets();
  const { next } = useLocalSearchParams<{ next?: string }>();
  const signIn = useAuth((s) => s.signIn);
  const setUser = useAuth((s) => s.setUser);
  const [step, setStep] = useState<"phone" | "code" | "name">("phone");
  const [cc, setCc] = useState("+998");
  const [digits, setDigits] = useState("");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [wait, setWait] = useState(0);
  const [channel, setChannel] = useState<string | undefined>();
  const [requestId, setRequestId] = useState<string | undefined>();
  // Prelude's delivery reports: the channel it ended up on, or that the code could not be delivered.
  const delivery = useCodeDelivery(step === "code" ? requestId : undefined);
  const via = delivery?.channel ?? channel;
  const codeInput = useRef<TextInputInstance>(null);
  const phone = normalizePhone(`${cc}${digits}`);

  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  const finish = (user: User | null = useAuth.getState().user) => {
    const home = homeFor(user, useSettings.getState().customerMode);
    if (next) router.replace(next as never);
    // Couriers go to their section; customers return to where they came from.
    else if (home !== "/") router.replace(home);
    else if (router.canGoBack()) router.back();
    else router.replace("/");
  };

  const requestCode = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ resendAfterSec: number; channel?: string; requestId?: string }>("/auth/otp/request", { body: { phone, locale, platform: PLATFORM } });
      setWait(r.resendAfterSec);
      setChannel(r.channel);
      setRequestId(r.requestId);
      setStep("code");
      setTimeout(() => codeInput.current?.focus(), 300);
    } catch (e) {
      const { code: c, body } = e as ApiError;
      // A code was already sent within the last minute: go on, let the user type it and say when to ask for another.
      if (c === "otp_too_soon") {
        setWait(Number(body.resendAfterSec) || 60);
        setStep("code");
      } else setErr(c);
    } finally {
      setBusy(false);
    }
  };

  // The code being checked now: some Android keyboards report the same text twice, and a second check of a
  // code the first one already used would answer "expired".
  const checking = useRef<string | null>(null);
  const verify = async (value: string) => {
    if (checking.current === value) return;
    checking.current = value;
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ token: string; user: User; isNew: boolean }>("/auth/otp/verify", { body: { phone, code: value } });
      await signIn(r.token, r.user);
      if (r.isNew) setStep("name");
      else finish(r.user);
    } catch (e) {
      const c = (e as ApiError).code;
      setErr(c);
      setCode("");
      // The code is used up or too old: offer a new one at once.
      if (c === "otp_expired") setWait(0);
    } finally {
      checking.current = null;
      setBusy(false);
    }
  };

  const saveName = async () => {
    setBusy(true);
    try {
      setUser(await api<User>("/me", { method: "PATCH", body: { name: name.trim() } }));
      finish();
    } catch (e) {
      setErr((e as ApiError).code);
    } finally {
      setBusy(false);
    }
  };

  return (
    // The button at the bottom stays above the keyboard. On iPhones the screen is a card that starts a little under the status bar.
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={Platform.OS === "ios" ? insets.top + 10 : 0} style={{ flex: 1, backgroundColor: th.background }}>
      <Bar onBack={step === "code" ? () => { setErr(null); setCode(""); setStep("phone"); } : undefined} />
      <ScrollView contentContainerStyle={{ flexGrow: 1, padding: 22, paddingBottom: insets.bottom + 16 }} keyboardShouldPersistTaps="handled">
        {step === "phone" ? (
          <>
            <Logo color={th.primaryDark} size={26} />
            <T bold size={26} style={{ marginTop: 24, marginBottom: 6 }}>{t("login.title")}</T>
            <T muted>{t("login.subtitle")}</T>
            <Row gap={8} style={{ marginTop: 22, flexWrap: "wrap", direction: "ltr" }}>
              {CODES.map((c) => <Opt key={c} label={c} on={cc === c} onPress={() => setCc(c)} />)}
            </Row>
            <Row gap={10} style={{ marginTop: 14, direction: "ltr", borderBottomWidth: 2, borderBottomColor: err ? th.danger : th.primary }}>
              <T bold size={26}>{cc}</T>
              <TextInput
                testID="phone"
                value={digits}
                onChangeText={(v) => setDigits(latinDigits(v).replace(/\D/g, "").slice(0, 12))}
                keyboardType="phone-pad"
                autoComplete="tel-national"
                accessibilityLabel={t("login.phone")}
                autoFocus
                placeholder="90 123 45 67"
                placeholderTextColor={th.muted}
                style={{ flex: 1, minWidth: 0, fontSize: 26, fontWeight: "700", color: th.text, paddingVertical: 8, letterSpacing: 0.5, outlineStyle: "solid", outlineWidth: 0 }}
              />
            </Row>
            {err ? <T style={{ color: th.danger, marginTop: 10 }}>{errorText(t, err)}</T> : null}
            <View style={{ flex: 1, minHeight: 24 }} />
            {__DEV__ ? <Hint icon="flask" style={{ marginBottom: 10 }}>{t("login.devHint")}</Hint> : null}
            <Btn title={t("login.getCode")} disabled={digits.length < 7} loading={busy} onPress={requestCode} />
            <T muted size={12} style={{ textAlign: "center", marginTop: 10 }}>{t("login.terms")}</T>
          </>
        ) : step === "code" ? (
          <>
            <T bold size={26} style={{ marginTop: 10, marginBottom: 6 }}>{t("login.codeTitle")}</T>
            <T muted>{t("login.codeSent", { phone: ltr(phone) })}</T>
            {delivery?.delivery === "undeliverable" ? (
              <Hint icon="warning-circle" tone="warn" style={{ marginTop: 12 }}>{t("login.undelivered")}</Hint>
            ) : via && via in VIA ? (
              <Hint icon="chat-circle-dots" style={{ marginTop: 12 }}>{t(VIA[via as keyof typeof VIA])}</Hint>
            ) : null}
            <Pressable onPress={() => codeInput.current?.focus()} style={{ flexDirection: "row", gap: 12, justifyContent: "center", marginVertical: 24, direction: "ltr" }}>
              {[0, 1, 2, 3].map((i) => (
                <View key={i} style={{ width: 56, height: 64, borderRadius: 16, backgroundColor: th.card, borderWidth: 2, borderColor: err ? th.danger : code.length === i ? th.primary : "#C3C8C4", alignItems: "center", justifyContent: "center" }}>
                  <T bold size={28}>{code[i] ?? ""}</T>
                </View>
              ))}
            </Pressable>
            <TextInput
              ref={codeInput}
              testID="code"
              accessibilityLabel={t("login.codeTitle")}
              value={code}
              onChangeText={(v) => {
                const c = latinDigits(v).replace(/\D/g, "").slice(0, 4);
                setCode(c);
                if (c.length === 4 && c !== code) void verify(c);
              }}
              keyboardType="number-pad"
              textContentType="oneTimeCode"
              autoComplete="sms-otp"
              autoFocus
              maxLength={4}
              style={{ position: "absolute", opacity: 0, width: 1, height: 1 }}
            />
            {err ? <T style={{ color: th.danger, textAlign: "center" }}>{errorText(t, err)}</T> : null}
            <View style={{ alignItems: "center", marginTop: 8 }}>
              {wait > 0 ? <T muted>{t("login.resendIn", { s: num(wait) })}</T> : <Btn kind="secondary" title={t("login.resend")} onPress={requestCode} />}
            </View>
            {__DEV__ ? <Hint icon="flask" style={{ marginTop: 16 }}>{t("login.devHint")}</Hint> : null}
          </>
        ) : (
          <>
            <T bold size={26} style={{ marginTop: 10, marginBottom: 6 }}>{t("login.nameTitle")}</T>
            <T muted>{t("login.nameHint")}</T>
            <TextInput
              value={name}
              onChangeText={setName}
              autoFocus
              autoComplete="given-name"
              accessibilityLabel={t("login.name")}
              placeholder={t("login.name")}
              placeholderTextColor={th.muted}
              style={{ fontSize: 26, fontWeight: "700", color: th.text, borderBottomWidth: 2, borderBottomColor: th.primary, paddingVertical: 8, marginTop: 24, textAlign: start, outlineStyle: "solid", outlineWidth: 0 }}
            />
            {err ? <T style={{ color: th.danger, marginTop: 10 }}>{errorText(t, err)}</T> : null}
            <View style={{ flex: 1, minHeight: 24 }} />
            <Btn title={t("login.continue")} disabled={!name.trim()} loading={busy} onPress={saveName} />
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
