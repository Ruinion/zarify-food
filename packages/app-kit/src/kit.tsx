import { Image } from "expo-image";
import { router } from "expo-router";
import { type ReactNode, useId } from "react";
import { ActivityIndicator, Modal, Pressable, type StyleProp, StyleSheet, Text, type TextStyle, View, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Defs, G, LinearGradient, Path, Pattern, Rect, Stop, Circle } from "react-native-svg";
import { useDir, useKitLabels, useTheme } from "./context";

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
        <Path fill={th.accent} d="M50 0L61 25L85 15L75 39L100 50L75 61L85 85L61 75L50 100L39 75L15 85L25 61L0 50L25 39L15 15L39 25Z" />
      </Svg>
      <Text style={{ fontWeight: "800", fontSize: size, color, letterSpacing: -0.3, writingDirection: "ltr" }}>
        Zarify<Text style={{ color: th.accent }}>Food</Text>
      </Text>
    </View>
  );
}

export function Btn({ title, onPress, kind = "primary", disabled, loading, right, style }: {
  title: string; onPress?: () => void; kind?: "primary" | "secondary" | "outline" | "danger"; disabled?: boolean; loading?: boolean; right?: string; style?: StyleProp<ViewStyle>;
}) {
  const th = useTheme();
  const bg = { primary: th.primary, secondary: th.background, outline: "#fff", danger: "#fdecec" }[kind];
  const fg = { primary: "#fff", secondary: th.text, outline: th.primary, danger: th.danger }[kind];
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        { backgroundColor: bg, borderRadius: th.radius.button, paddingVertical: 15, paddingHorizontal: 18, flexDirection: "row", alignItems: "center", justifyContent: right ? "space-between" : "center", gap: 8, opacity: disabled ? 0.45 : pressed ? 0.85 : 1 },
        kind === "outline" && { borderWidth: 1.5, borderColor: th.primary },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : <Text style={{ color: fg, fontWeight: "700", fontSize: 17 }}>{title}</Text>}
      {right && !loading ? <Text style={{ color: fg, fontWeight: "700", fontSize: 16 }}>{right}</Text> : null}
    </Pressable>
  );
}

export function Chip({ label, on, onPress }: { label: string; on?: boolean; onPress?: () => void }) {
  const th = useTheme();
  return (
    <Pressable onPress={onPress} style={{ paddingVertical: 8, paddingHorizontal: 13, borderRadius: th.radius.chip, backgroundColor: on ? th.primary : th.card, borderWidth: 1, borderColor: on ? th.primary : th.line }}>
      <Text style={{ fontWeight: "600", fontSize: 14, color: on ? "#fff" : th.text }}>{label}</Text>
    </Pressable>
  );
}

/** Option button used in checkout (delivery/pickup, time, tip). */
export function Opt({ label, on, onPress, style }: { label: string; on?: boolean; onPress?: () => void; style?: StyleProp<ViewStyle> }) {
  const th = useTheme();
  return (
    <Pressable onPress={onPress} style={[{ paddingVertical: 10, paddingHorizontal: 14, borderRadius: 12, backgroundColor: on ? th.tint : th.background, borderWidth: 1.5, borderColor: on ? th.primary : "transparent", alignItems: "center" }, style]}>
      <Text style={{ fontWeight: "600", fontSize: 14, color: on ? th.primaryDark : th.text }}>{label}</Text>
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
export function Li({ icon, title, sub, right, onPress, last }: { icon?: string; title: ReactNode; sub?: ReactNode; right?: ReactNode; onPress?: () => void; last?: boolean }) {
  const th = useTheme();
  const { rtl } = useDir();
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 13, borderBottomWidth: last ? 0 : 1, borderBottomColor: th.line }}>
      {icon ? (
        <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: th.tint, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ fontSize: 18 }}>{icon}</Text>
        </View>
      ) : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        {typeof title === "string" ? <T>{title}</T> : title}
        {sub ? (typeof sub === "string" ? <T muted size={13} style={{ marginTop: 2 }}>{sub}</T> : sub) : null}
      </View>
      {right ?? (onPress ? <T muted size={20}>{rtl ? "‹" : "›"}</T> : null)}
    </Pressable>
  );
}

export function SumRow({ label, value, total, green }: { label: string; value: string; total?: boolean; green?: boolean }) {
  const th = useTheme();
  return (
    <Row style={[{ justifyContent: "space-between", paddingVertical: 5 }, total && { borderTopWidth: 1, borderTopColor: th.line, marginTop: 6, paddingTop: 10 }]}>
      <T bold={total ? 800 : false} size={total ? 18 : 15}>{label}</T>
      <T bold={total ? 800 : green ? 600 : false} size={total ? 18 : 15} style={green ? { color: th.primary } : undefined}>{value}</T>
    </Row>
  );
}

/** Image with an emoji placeholder, as in the prototype. */
export function Photo({ uri, emoji, style }: { uri?: string; emoji?: string; style?: StyleProp<ViewStyle> }) {
  const th = useTheme();
  return (
    <View style={[{ backgroundColor: th.tint, overflow: "hidden", alignItems: "center", justifyContent: "center" }, style]}>
      <Text style={{ fontSize: 40, position: "absolute" }}>{emoji ?? "🍽️"}</Text>
      {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} /> : null}
    </View>
  );
}

/** − qty + control; `light` for cart rows. */
export function Stepper({ qty, label, onInc, onDec, light }: { qty: number; label: string; onInc: () => void; onDec: () => void; light?: boolean }) {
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
      <Pressable accessibilityLabel="−" onPress={onDec} style={{ width: 38, height: 36, alignItems: "center", justifyContent: "center" }}>
        <Text style={{ color: fg, fontSize: 20 }}>−</Text>
      </Pressable>
      <Text style={{ color: fg, fontWeight: "700" }}>{label}</Text>
      <Pressable accessibilityLabel="+" onPress={onInc} style={{ width: 38, height: 36, alignItems: "center", justifyContent: "center" }}>
        <Text style={{ color: fg, fontSize: 20 }}>+</Text>
      </Pressable>
    </View>
  );
}

/** Simple top bar with back button and centered title. */
export function Bar({ title, back = true, right }: { title?: string; back?: boolean; right?: ReactNode }) {
  const th = useTheme();
  const insets = useSafeAreaInsets();
  const { rtl } = useDir();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingBottom: 10, paddingTop: insets.top + 10, backgroundColor: th.card, borderBottomWidth: 1, borderBottomColor: th.line, minHeight: 56 }}>
      {back ? <IconBtn icon={rtl ? "›" : "‹"} onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} /> : <View style={{ width: 36 }} />}
      <T bold size={17} numberOfLines={1} style={{ flex: 1, textAlign: "center" }}>{title ?? ""}</T>
      {right ?? <View style={{ width: 36 }} />}
    </View>
  );
}

export function IconBtn({ icon, onPress, light }: { icon: string; onPress?: () => void; light?: boolean }) {
  const th = useTheme();
  return (
    <Pressable onPress={onPress} style={{ width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: light ? "rgba(255,255,255,.95)" : th.background }}>
      <Text style={{ fontSize: 20, color: th.text }}>{icon}</Text>
    </Pressable>
  );
}

export function Hint({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const th = useTheme();
  return (
    <View style={[{ backgroundColor: th.tint, borderRadius: 14, padding: 12 }, style]}>
      <Text style={{ color: th.primaryDark, fontSize: 13, lineHeight: 19 }}>{children}</Text>
    </View>
  );
}

export function Empty({ emoji, title, text, action }: { emoji: string; title: string; text?: string; action?: ReactNode }) {
  return (
    <View style={{ alignItems: "center", paddingVertical: 60, paddingHorizontal: 30, gap: 6 }}>
      <Text style={{ fontSize: 64, marginBottom: 6 }}>{emoji}</Text>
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

/** Bottom sheet built on Modal (works on iOS, Android and web). */
export function Sheet({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: ReactNode }) {
  const th = useTheme();
  const insets = useSafeAreaInsets();
  const { rtl } = useDir();
  const labels = useKitLabels();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: "flex-end", direction: rtl ? "rtl" : "ltr" }}>
        <Pressable accessibilityLabel={labels.close} onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,.4)" }]} />
        <View style={{ backgroundColor: th.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: "92%", paddingBottom: insets.bottom + 8, width: "100%", maxWidth: 480, alignSelf: "center" }}>
          <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: "#d0d3d0", alignSelf: "center", marginVertical: 8 }} />
          {children}
        </View>
      </View>
    </Modal>
  );
}
