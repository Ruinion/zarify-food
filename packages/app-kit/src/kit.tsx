import { Image } from "expo-image";
import { router } from "expo-router";
import { type ReactNode, useEffect, useId, useRef } from "react";
import { ActivityIndicator, type ColorValue, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, type ScrollViewProps, type StyleProp, StyleSheet, Text, type TextStyle, View, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Defs, G, LinearGradient, Path, Pattern, Rect, Stop, Circle } from "react-native-svg";
import { FLIP_IN_RTL, type IconName, type IconWeight } from "@zarify/icons";
import { Icon as Glyph } from "@zarify/icons/native";
import { useDir, useKitLabels, useTheme } from "./context";

export type { IconName, IconWeight } from "@zarify/icons";

/** A Phosphor icon in the theme's text colour; arrows and chevrons mirror themselves in Farsi. */
export function Icon({ name, size = 20, color, weight, label, style }: {
  name: IconName; size?: number; color?: string; weight?: IconWeight; label?: string; style?: StyleProp<ViewStyle>;
}) {
  const th = useTheme();
  const { rtl } = useDir();
  return <Glyph name={name} size={size} color={color ?? th.text} weight={weight} label={label} flip={rtl && FLIP_IN_RTL.has(name)} style={style} />;
}

/** A tab bar icon: outlined, filled when its tab is open, in the tab bar's colour. */
export function tabIcon(name: IconName) {
  return function TabIcon({ focused, color }: { focused: boolean; color: ColorValue }) {
    return <Glyph name={name} size={24} weight={focused ? "fill" : "regular"} color={color} />;
  };
}

/** An icon in front of a line of text (an address, a comment, a store name). */
export function IconText({ icon, children, color, iconColor, size = 15, bold, muted, numberOfLines, style }: {
  icon: IconName; children: ReactNode; color?: string; iconColor?: string; size?: number; bold?: boolean | 600 | 700 | 800; muted?: boolean; numberOfLines?: number; style?: StyleProp<ViewStyle>;
}) {
  const th = useTheme();
  return (
    <View style={[{ flexDirection: "row", alignItems: "flex-start", gap: 6 }, style]}>
      <Icon name={icon} size={Math.round(size * 1.2)} color={iconColor ?? color ?? th.muted} style={{ marginTop: Math.round(size * 0.05) }} />
      <T size={size} bold={bold} muted={muted} numberOfLines={numberOfLines} style={[{ flexShrink: 1 }, color ? { color } : null]}>{children}</T>
    </View>
  );
}

/** Text that follows the UI direction (right-aligned in Farsi). */
export function T({ style, children, numberOfLines, bold, muted, size }: {
  style?: StyleProp<TextStyle>; children: ReactNode; numberOfLines?: number; bold?: boolean | 600 | 700 | 800; muted?: boolean; size?: number;
}) {
  const th = useTheme();
  const { start } = useDir();
  const weight = bold === true ? "700" : bold ? (String(bold) as TextStyle["fontWeight"]) : "400";
  return (
    <Text numberOfLines={numberOfLines} style={[{ color: muted ? th.muted : th.text, fontSize: size ?? 15, fontWeight: weight, textAlign: start }, style]}>
      {children}
    </Text>
  );
}

/**
 * SVG ids are global in a web page. Screens kept in the navigation stack stay mounted (hidden), and
 * a shared id would point at a hidden screen's definition, so each instance gets its own.
 */
function useSvgId() {
  return useId().replace(/[^a-zA-Z0-9]/g, "");
}

/** The 8-point-star geometric pattern from the prototype, over a primary gradient. */
export function PatternBg({ radius = 0 }: { radius?: number }) {
  const th = useTheme();
  const id = useSvgId();
  return (
    <View style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: "hidden" }]} pointerEvents="none">
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={`g${id}`} x1="0" y1="0" x2="0.6" y2="1">
            <Stop offset="0" stopColor={th.primary} />
            <Stop offset="1" stopColor={th.primaryDark} />
          </LinearGradient>
          <Pattern id={`p${id}`} width="56" height="56" patternUnits="userSpaceOnUse">
            <G fill="none" stroke="#fff" strokeOpacity={0.13} strokeWidth={1.2}>
              <Path d="M28 6l6.4 15.6L50 28l-15.6 6.4L28 50l-6.4-15.6L6 28l15.6-6.4z" />
              <Rect x="16" y="16" width="24" height="24" transform="rotate(45 28 28)" />
              <Rect x="16" y="16" width="24" height="24" />
              <Circle cx="28" cy="28" r="4" />
            </G>
          </Pattern>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#g${id})`} />
        <Rect width="100%" height="100%" fill={`url(#p${id})`} />
      </Svg>
    </View>
  );
}

/** Diagonal two-colour gradient filling its parent. */
export function Gradient({ from, to }: { from: string; to: string }) {
  const id = `d${useSvgId()}`;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={from} />
            <Stop offset="1" stopColor={to} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

export function Logo({ color = "#fff", size = 20 }: { color?: string; size?: number }) {
  const th = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <Svg width={size + 2} height={size + 2} viewBox="0 0 100 100">
        <Path fill={th.accent} d="M12 72C34 68 60 52 88 16C80 46 62 68 30 76Z M18 82C40 80 60 72 78 56C68 74 50 84 28 86Z M24 92C40 92 54 88 64 82C56 91 44 95 32 95Z" />
      </Svg>
      <Text style={{ fontWeight: "800", fontSize: size, color, letterSpacing: -0.3, writingDirection: "ltr" }}>
        Shaeen<Text style={{ color: th.accent }}> Adolt</Text>
      </Text>
    </View>
  );
}

export function Btn({ title, icon, label, onPress, kind = "primary", disabled, loading, right, style }: {
  title?: string; icon?: IconName; /** Read aloud for an icon-only button. */ label?: string;
  onPress?: () => void; kind?: "primary" | "secondary" | "outline" | "danger"; disabled?: boolean; loading?: boolean; right?: string; style?: StyleProp<ViewStyle>;
}) {
  const th = useTheme();
  const bg = { primary: th.primary, secondary: th.background, outline: "#fff", danger: "#fdecec" }[kind];
  const fg = { primary: "#fff", secondary: th.text, outline: th.primary, danger: th.danger }[kind];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        { backgroundColor: bg, borderRadius: th.radius.button, paddingVertical: 15, paddingHorizontal: 18, flexDirection: "row", alignItems: "center", justifyContent: right ? "space-between" : "center", gap: 8, opacity: disabled ? 0.45 : pressed ? 0.85 : 1 },
        kind === "outline" && { borderWidth: 1.5, borderColor: th.primary },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1 }}>
          {icon ? <Icon name={icon} size={20} color={fg} /> : null}
          {title ? <Text style={{ color: fg, fontWeight: "700", fontSize: 17, flexShrink: 1 }}>{title}</Text> : null}
        </View>
      )}
      {right && !loading ? <Text style={{ color: fg, fontWeight: "700", fontSize: 16 }}>{right}</Text> : null}
    </Pressable>
  );
}

export function Chip({ label, icon, iconColor, on, onPress }: { label: string; icon?: IconName; iconColor?: string; on?: boolean; onPress?: () => void }) {
  const th = useTheme();
  const fg = on ? "#fff" : th.text;
  return (
    <Pressable onPress={onPress} style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 8, paddingHorizontal: 13, borderRadius: th.radius.chip, backgroundColor: on ? th.primary : th.card, borderWidth: 1, borderColor: on ? th.primary : th.line }}>
      {icon ? <Icon name={icon} size={16} weight={iconColor && !on ? "fill" : "regular"} color={on ? fg : (iconColor ?? fg)} /> : null}
      <Text style={{ fontWeight: "600", fontSize: 14, color: fg }}>{label}</Text>
    </Pressable>
  );
}

/** Option button used in checkout (delivery/pickup, time, tip). */
export function Opt({ label, icon, on, onPress, style }: { label: string; icon?: IconName; on?: boolean; onPress?: () => void; style?: StyleProp<ViewStyle> }) {
  const th = useTheme();
  const fg = on ? th.primaryDark : th.text;
  return (
    <Pressable onPress={onPress} style={[{ flexDirection: "row", gap: 6, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 12, backgroundColor: on ? th.tint : th.background, borderWidth: 1.5, borderColor: on ? th.primary : "transparent", alignItems: "center", justifyContent: "center" }, style]}>
      {icon ? <Icon name={icon} size={18} color={fg} /> : null}
      <Text style={{ fontWeight: "600", fontSize: 14, color: fg }}>{label}</Text>
    </Pressable>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const th = useTheme();
  return <View style={[{ backgroundColor: th.card, borderRadius: th.radius.card, marginHorizontal: 16, marginVertical: 6, padding: 14 }, style]}>{children}</View>;
}

export function Row({ children, style, gap = 12 }: { children: ReactNode; style?: StyleProp<ViewStyle>; gap?: number }) {
  return <View style={[{ flexDirection: "row", alignItems: "center", gap }, style]}>{children}</View>;
}

/** List row: icon, title, subtitle, optional right side. */
export function Li({ icon, iconColor, title, sub, right, onPress, last }: {
  icon?: IconName; iconColor?: string; title: ReactNode; sub?: ReactNode; right?: ReactNode; onPress?: () => void; last?: boolean;
}) {
  const th = useTheme();
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 13, borderBottomWidth: last ? 0 : 1, borderBottomColor: th.line }}>
      {icon ? (
        <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: th.tint, alignItems: "center", justifyContent: "center" }}>
          <Icon name={icon} size={20} color={iconColor ?? th.primary} />
        </View>
      ) : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        {typeof title === "string" ? <T>{title}</T> : title}
        {sub ? (typeof sub === "string" ? <T muted size={13} style={{ marginTop: 2 }}>{sub}</T> : sub) : null}
      </View>
      {right ?? (onPress ? <Icon name="caret-right" size={18} color={th.muted} /> : null)}
    </Pressable>
  );
}

export function SumRow({ label, icon, iconColor, value, total, green }: { label: string; icon?: IconName; iconColor?: string; value: string; total?: boolean; green?: boolean }) {
  const th = useTheme();
  return (
    <Row style={[{ justifyContent: "space-between", paddingVertical: 5 }, total && { borderTopWidth: 1, borderTopColor: th.line, marginTop: 6, paddingTop: 10 }]}>
      {icon ? (
        <Row gap={6} style={{ flexShrink: 1 }}>
          <Icon name={icon} size={18} weight={iconColor ? "fill" : "regular"} color={iconColor ?? th.muted} />
          <T bold={total ? 800 : false} size={total ? 18 : 15}>{label}</T>
        </Row>
      ) : <T bold={total ? 800 : false} size={total ? 18 : 15}>{label}</T>}
      <T bold={total ? 800 : green ? 600 : false} size={total ? 18 : 15} style={green ? { color: th.primary } : undefined}>{value}</T>
    </Row>
  );
}

/** Image with a placeholder underneath: the dish's own emoji (typed by the venue) or an icon. */
export function Photo({ uri, emoji, icon = "fork-knife", style }: { uri?: string; emoji?: string; icon?: IconName; style?: StyleProp<ViewStyle> }) {
  const th = useTheme();
  return (
    <View style={[{ backgroundColor: th.tint, overflow: "hidden", alignItems: "center", justifyContent: "center" }, style]}>
      {emoji ? <Text style={{ fontSize: 40, position: "absolute" }}>{emoji}</Text> : <Icon name={icon} size={40} weight="duotone" color={th.primary} style={{ position: "absolute", opacity: 0.55 }} />}
      {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} /> : null}
    </View>
  );
}

/** − qty + control; `light` for cart rows. `dec`: what − does now, when it is not simply one step less. */
export function Stepper({ qty, label, onInc, onDec, light, dec }: { qty: number; label: string; onInc: () => void; onDec: () => void; light?: boolean; dec?: "remove" | "off" }) {
  const th = useTheme();
  const fg = light ? th.text : "#fff";
  if (!qty) {
    return (
      <Pressable onPress={onInc} style={{ backgroundColor: th.background, borderRadius: 12, paddingVertical: 9, alignItems: "center" }}>
        <Text style={{ fontWeight: "700", fontSize: 15, color: th.text }}>+ {label}</Text>
      </Pressable>
    );
  }
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: light ? th.background : th.primary, borderRadius: 12 }}>
      <Pressable accessibilityRole="button" accessibilityLabel="−" hitSlop={6} disabled={dec === "off"} onPress={onDec} style={{ width: 38, height: 36, alignItems: "center", justifyContent: "center", opacity: dec === "off" ? 0.4 : 1 }}>
        {dec === "remove" ? <Icon name="trash" size={17} color={fg} /> : <Text style={{ color: fg, fontSize: 20 }}>−</Text>}
      </Pressable>
      <Text style={{ color: fg, fontWeight: "700" }}>{label}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="+" hitSlop={6} onPress={onInc} style={{ width: 38, height: 36, alignItems: "center", justifyContent: "center" }}>
        <Text style={{ color: fg, fontSize: 20 }}>+</Text>
      </Pressable>
    </View>
  );
}

/** Simple top bar with back button and centered title. */
export function Bar({ title, back = true, right }: { title?: string; back?: boolean; right?: ReactNode }) {
  const th = useTheme();
  const insets = useSafeAreaInsets();
  const labels = useKitLabels();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingBottom: 10, paddingTop: insets.top + 10, backgroundColor: th.card, borderBottomWidth: 1, borderBottomColor: th.line, minHeight: 56 }}>
      {back ? <IconBtn icon="caret-left" label={labels.back} onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} /> : <View style={{ width: 36 }} />}
      <T bold size={17} numberOfLines={1} style={{ flex: 1, textAlign: "center" }}>{title ?? ""}</T>
      {right ?? <View style={{ width: 36 }} />}
    </View>
  );
}

export function IconBtn({ icon, label, onPress, light }: { icon: IconName; label: string; onPress?: () => void; light?: boolean }) {
  const th = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: light ? "rgba(255,255,255,.95)" : th.background }}>
      <Icon name={icon} size={20} color={th.text} />
    </Pressable>
  );
}

/** A note in a tinted box; `tone="warn"` for problems the user should fix. */
export function Hint({ children, icon = "info", tone, style }: { children: ReactNode; icon?: IconName; tone?: "warn"; style?: StyleProp<ViewStyle> }) {
  const th = useTheme();
  const { start } = useDir();
  const warn = tone === "warn";
  const fg = warn ? th.newOrderText : th.primaryDark;
  return (
    <View style={[{ flexDirection: "row", gap: 8, backgroundColor: warn ? th.newOrderBg : th.tint, borderRadius: 14, padding: 12 }, style]}>
      <Icon name={icon} size={18} color={fg} />
      <Text style={{ flex: 1, color: fg, fontSize: 13, lineHeight: 19, textAlign: start }}>{children}</Text>
    </View>
  );
}

export function Empty({ icon, title, text, action }: { icon: IconName; title: string; text?: string; action?: ReactNode }) {
  const th = useTheme();
  return (
    <View style={{ alignItems: "center", paddingVertical: 60, paddingHorizontal: 30, gap: 6 }}>
      <View style={{ width: 104, height: 104, borderRadius: 52, backgroundColor: th.tint, alignItems: "center", justifyContent: "center", marginBottom: 10 }}>
        <Icon name={icon} size={56} weight="duotone" color={th.primary} />
      </View>
      <T bold size={19} style={{ textAlign: "center" }}>{title}</T>
      {text ? <T muted style={{ textAlign: "center" }}>{text}</T> : null}
      {action ? <View style={{ marginTop: 16, alignSelf: "stretch" }}>{action}</View> : null}
    </View>
  );
}

export function Loading() {
  const th = useTheme();
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 40 }}>
      <ActivityIndicator color={th.primary} size="large" />
    </View>
  );
}

/** For scrolling screens with text fields: dragging puts the keyboard away. (On the web a programmatic scroll would too.) */
export const DRAG_CLOSES_KEYBOARD = { keyboardShouldPersistTaps: "handled", keyboardDismissMode: Platform.OS === "web" ? "none" : "on-drag" } as const;

/**
 * A screen whose bottom part (a button, a message box) stays above the keyboard. That part keeps its own space for
 * the phone's bottom edge, which goes behind the keyboard while it is open.
 */
export function AboveKeyboard({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const insets = useSafeAreaInsets();
  return <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={-insets.bottom} style={[{ flex: 1 }, style]}>{children}</KeyboardAvoidingView>;
}

/**
 * The scrolling part of a form: the field being typed in stays above the keyboard, and dragging the form or tapping
 * beside the fields puts the keyboard away. iPhones move the content themselves; Android needs the room made for it.
 */
export function FormScroll(props: ScrollViewProps) {
  return (
    <KeyboardAvoidingView behavior="padding" enabled={Platform.OS === "android"} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets {...DRAG_CLOSES_KEYBOARD} {...props} />
    </KeyboardAvoidingView>
  );
}

/**
 * Bottom sheet built on Modal (works on iOS, Android and web). `footer` stays in view under content that scrolls.
 * An iPhone shows one sheet at a time: a second one goes inside the first, and what opens another window
 * (the camera, the photo library) waits for `onClosed`.
 */
export function Sheet({ visible, onClose, onClosed, footer, children }: { visible: boolean; onClose: () => void; /** It is gone from the screen. */ onClosed?: () => void; footer?: ReactNode; children: ReactNode }) {
  const th = useTheme();
  const insets = useSafeAreaInsets();
  const { rtl } = useDir();
  const labels = useKitLabels();
  // Only iPhones report the end of the closing animation, and only they need to wait for it.
  const wasVisible = useRef(false);
  useEffect(() => {
    if (Platform.OS !== "ios" && wasVisible.current && !visible) onClosed?.();
    wasVisible.current = visible;
  }, [visible]);
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} onDismiss={Platform.OS === "ios" ? onClosed : undefined}>
      {/* On Android the sheet's window shrinks above the keyboard by itself. */}
      <KeyboardAvoidingView behavior="padding" enabled={Platform.OS === "ios"} keyboardVerticalOffset={-insets.bottom} style={{ flex: 1, justifyContent: "flex-end", direction: rtl ? "rtl" : "ltr" }}>
        <Pressable accessibilityLabel={labels.close} onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,.4)" }]} />
        <View style={{ backgroundColor: th.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: "92%", paddingBottom: insets.bottom + 8, width: "100%", maxWidth: 480, alignSelf: "center" }}>
          <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: "#d0d3d0", alignSelf: "center", marginVertical: 8 }} />
          {children}
          {footer ? <View style={{ paddingHorizontal: 18, paddingTop: 12, paddingBottom: 6, borderTopWidth: 1, borderTopColor: th.line }}>{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
