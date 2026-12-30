import { Image } from "expo-image";
import { router } from "expo-router";
import { type ReactNode, type Ref, useEffect, useId, useRef, useState } from "react";
import {
  ActivityIndicator, type ColorValue, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, type ScrollViewProps, type StyleProp, StyleSheet, Text, TextInput, type TextInputInstance, type TextInputProps, type TextStyle, View, type ViewStyle,
} from "react-native";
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

// Plain ranges: the phones' JavaScript engine may not know \p{Script=…}.
const FARSI = /[\u0600-\u06FF]/;
const LATIN_OR_CYRILLIC_FIRST = /^[^A-Za-z\u00C0-\u04FF\u0600-\u06FF]*[A-Za-z\u00C0-\u04FF]/;

/**
 * Each text runs in the direction of its first letter, so a Farsi sentence that starts with a Latin name would run
 * left to right. An invisible mark at its start keeps it right to left.
 */
function inUiDirection(children: ReactNode, rtl: boolean): ReactNode {
  if (!rtl) return children;
  const parts = Array.isArray(children) ? (children as ReactNode[]) : [children];
  if (!parts.every((c) => typeof c === "string" || typeof c === "number")) return children;
  const text = parts.join("");
  return LATIN_OR_CYRILLIC_FIRST.test(text) && FARSI.test(text) ? `\u200F${text}` : children;
}

/** Text that follows the UI direction (right-aligned in Farsi). */
export function T({ style, children, numberOfLines, bold, muted, size }: {
  style?: StyleProp<TextStyle>; children: ReactNode; numberOfLines?: number; bold?: boolean | 600 | 700 | 800; muted?: boolean; size?: number;
}) {
  const th = useTheme();
  const { start, rtl } = useDir();
  const weight = bold === true ? "700" : bold ? (String(bold) as TextStyle["fontWeight"]) : "400";
  return (
    <Text numberOfLines={numberOfLines} style={[{ color: muted ? th.muted : th.text, fontSize: size ?? 15, fontWeight: weight, textAlign: start }, style]}>
      {inUiDirection(children, rtl)}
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

/** The app's name; the gold half is lighter on a dark header and darker on a light page, to stay readable. */
export function Logo({ color = "#fff", size = 20 }: { color?: string; size?: number }) {
  const th = useTheme();
  const gold = color === "#fff" ? th.accentLight : th.accentDark;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <Svg width={size + 2} height={size + 2} viewBox="0 0 100 100">
        <Path fill={gold} d="M12 72C34 68 60 52 88 16C80 46 62 68 30 76Z M18 82C40 80 60 72 78 56C68 74 50 84 28 86Z M24 92C40 92 54 88 64 82C56 91 44 95 32 95Z" />
      </Svg>
      <Text style={{ fontWeight: "800", fontSize: size, color, letterSpacing: -0.3, writingDirection: "ltr" }}>
        Shaeen<Text style={{ color: gold }}> Adolt</Text>
      </Text>
    </View>
  );
}

/** `size="sm"` for a side action in a card or a header. A disabled button turns grey but stays readable. */
export function Btn({ title, icon, label, onPress, kind = "primary", size = "md", disabled, loading, right, style }: {
  title?: string; icon?: IconName; /** Read aloud for an icon-only button. */ label?: string;
  onPress?: () => void; /** `accent`: gold, for the dark headers. */ kind?: "primary" | "secondary" | "outline" | "danger" | "accent"; size?: "md" | "sm"; disabled?: boolean; loading?: boolean; right?: string; style?: StyleProp<ViewStyle>;
}) {
  const th = useTheme();
  const bg = disabled ? th.line : { primary: th.primary, secondary: th.control, outline: "#fff", danger: th.dangerBg, accent: th.accent }[kind];
  const fg = disabled ? th.muted : { primary: "#fff", secondary: th.text, outline: th.primary, danger: th.danger, accent: th.onAccent }[kind];
  const sm = size === "sm";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      aria-busy={loading}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        {
          backgroundColor: bg, borderRadius: sm ? th.radius.chip : th.radius.button, minHeight: sm ? 40 : 50, paddingVertical: sm ? 8 : 12, paddingHorizontal: 14,
          flexDirection: "row", alignItems: "center", justifyContent: right ? "space-between" : "center", gap: 8, opacity: pressed ? 0.85 : 1,
          borderWidth: kind === "outline" ? 1.5 : 0, borderColor: disabled ? th.line : th.primary,
        },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1 }}>
          {icon ? <Icon name={icon} size={sm ? 18 : 20} color={fg} /> : null}
          {title ? <Text style={{ color: fg, fontWeight: "700", fontSize: sm ? 14 : 16, flexShrink: 1, textAlign: "center" }}>{title}</Text> : null}
        </View>
      )}
      {right && !loading ? <Text style={{ color: fg, fontWeight: "700", fontSize: 16, flexShrink: 0 }}>{right}</Text> : null}
    </Pressable>
  );
}

export function Chip({ label, icon, iconColor, on, onPress }: { label: string; icon?: IconName; iconColor?: string; on?: boolean; onPress?: () => void }) {
  const th = useTheme();
  const fg = on ? "#fff" : th.text;
  return (
    <Pressable accessibilityRole="button" aria-selected={on} hitSlop={2} onPress={onPress} style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 40, paddingVertical: 8, paddingHorizontal: 13, borderRadius: th.radius.chip, backgroundColor: on ? th.primary : th.card, borderWidth: 1, borderColor: on ? th.primary : th.line }}>
      {icon ? <Icon name={icon} size={16} weight={iconColor && !on ? "fill" : "regular"} color={on ? fg : (iconColor ?? fg)} /> : null}
      <Text style={{ fontWeight: "600", fontSize: 14, color: fg }}>{label}</Text>
    </Pressable>
  );
}

/** Option button used in checkout (delivery/pickup, time, tip); `sub` is a second, quieter line. */
export function Opt({ label, sub, icon, on, onPress, style }: { label: string; sub?: string; icon?: IconName; on?: boolean; onPress?: () => void; style?: StyleProp<ViewStyle> }) {
  const th = useTheme();
  const fg = on ? th.primaryDark : th.text;
  return (
    <Pressable accessibilityRole="button" aria-selected={on} onPress={onPress} style={[{ flexDirection: "row", gap: 5, minHeight: 44, paddingVertical: 8, paddingHorizontal: 8, borderRadius: 12, backgroundColor: on ? th.tint : th.control, borderWidth: 1.5, borderColor: on ? th.primary : "transparent", alignItems: "center", justifyContent: "center" }, style]}>
      {icon ? <Icon name={icon} size={18} color={fg} /> : null}
      <View style={{ flexShrink: 1 }}>
        <Text style={{ fontWeight: "600", fontSize: 14, color: fg, textAlign: "center" }}>{label}</Text>
        {sub ? <Text style={{ fontSize: 12, color: on ? th.primaryDark : th.muted, textAlign: "center" }}>{sub}</Text> : null}
      </View>
    </Pressable>
  );
}

/** `list`: the card holds only `Li` rows, which bring their own spacing. */
export function Card({ children, list, style }: { children: ReactNode; list?: boolean; style?: StyleProp<ViewStyle> }) {
  const th = useTheme();
  return <View style={[{ backgroundColor: th.card, borderRadius: th.radius.card, marginHorizontal: 16, marginVertical: 6, paddingHorizontal: 14, paddingVertical: list ? 2 : 14 }, style]}>{children}</View>;
}

export function Row({ children, style, gap = 12 }: { children: ReactNode; style?: StyleProp<ViewStyle>; gap?: number }) {
  return <View style={[{ flexDirection: "row", alignItems: "center", gap }, style]}>{children}</View>;
}

/** List row: icon, title, subtitle, optional right side in place of the arrow, or a `badge` before it. With `checked` it is a switch. */
export function Li({ icon, iconColor, title, sub, right, badge, checked, onPress, last }: {
  icon?: IconName; iconColor?: string; title: ReactNode; sub?: ReactNode; right?: ReactNode; badge?: ReactNode; checked?: boolean; onPress?: () => void; last?: boolean;
}) {
  const th = useTheme();
  return (
    <Pressable accessibilityRole={checked !== undefined ? "switch" : onPress ? "button" : undefined} aria-checked={checked} onPress={onPress} disabled={!onPress} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48, paddingVertical: 12, borderBottomWidth: last ? 0 : 1, borderBottomColor: th.line, opacity: pressed ? 0.7 : 1 })}>
      {icon ? (
        <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: th.tint, alignItems: "center", justifyContent: "center" }}>
          <Icon name={icon} size={20} color={iconColor ?? th.primary} />
        </View>
      ) : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        {typeof title === "string" ? <T>{title}</T> : title}
        {sub ? (typeof sub === "string" ? <T muted size={13} style={{ marginTop: 2 }}>{sub}</T> : sub) : null}
      </View>
      {badge}
      {checked !== undefined ? <Toggle on={checked} /> : right ?? (onPress ? <Icon name="caret-right" size={18} color={th.muted} /> : null)}
    </Pressable>
  );
}

/** A label and its amount. A long label wraps; the amount never does. */
export function SumRow({ label, icon, iconColor, value, total, green }: { label: string; icon?: IconName; iconColor?: string; value: string; total?: boolean; green?: boolean }) {
  const th = useTheme();
  return (
    <Row style={[{ justifyContent: "space-between", alignItems: "flex-start", paddingVertical: 5 }, total && { borderTopWidth: 1, borderTopColor: th.line, marginTop: 6, paddingTop: 10 }]}>
      <Row gap={6} style={{ flex: 1, minWidth: 0 }}>
        {icon ? <Icon name={icon} size={18} weight={iconColor ? "fill" : "regular"} color={iconColor ?? th.muted} /> : null}
        <T bold={total ? 800 : false} size={total ? 18 : 15} style={{ flexShrink: 1 }}>{label}</T>
      </Row>
      <T bold={total ? 800 : green ? 600 : false} size={total ? 18 : 15} style={[{ flexShrink: 0 }, green ? { color: th.primary } : null]}>{value}</T>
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
      <Pressable accessibilityRole="button" onPress={onInc} style={{ backgroundColor: th.control, borderRadius: 12, minHeight: 40, paddingVertical: 8, paddingHorizontal: 6, alignItems: "center", justifyContent: "center" }}>
        <Text style={{ fontWeight: "700", fontSize: 15, color: th.text, textAlign: "center" }}>+ {label}</Text>
      </Pressable>
    );
  }
  const side = { width: 40, height: 40, alignItems: "center", justifyContent: "center" } as const;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: light ? th.control : th.primary, borderRadius: 12 }}>
      <Pressable accessibilityRole="button" accessibilityLabel="−" hitSlop={6} disabled={dec === "off"} onPress={onDec} style={[side, { opacity: dec === "off" ? 0.4 : 1 }]}>
        {dec === "remove" ? <Icon name="trash" size={17} color={fg} /> : <Text style={{ color: fg, fontSize: 20 }}>−</Text>}
      </Pressable>
      <Text style={{ color: fg, fontWeight: "700", flexShrink: 1, textAlign: "center" }}>{label}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="+" hitSlop={6} onPress={onInc} style={side}>
        <Text style={{ color: fg, fontSize: 20 }}>+</Text>
      </Pressable>
    </View>
  );
}

/** The look of an on/off switch; the row or button around it handles the press and has the "switch" role. */
export function Toggle({ on, onDark }: { on: boolean; /** On a header: green when on, translucent when off. */ onDark?: boolean }) {
  const th = useTheme();
  const w = onDark ? 36 : 48;
  const h = onDark ? 22 : 28;
  return (
    <View style={{ width: w, height: h, borderRadius: h / 2, flexShrink: 0, padding: 2, backgroundColor: onDark ? (on ? "#3DDC84" : "rgba(255,255,255,.4)") : on ? th.primary : "#A9B0AC", alignItems: on ? "flex-end" : "flex-start" }}>
      <View style={{ width: h - 4, height: h - 4, borderRadius: h / 2, backgroundColor: "#fff" }} />
    </View>
  );
}

/** Text typed on a search bar or under a label: no browser outline on the web build, the box around it shows the focus. */
const bare = { outlineStyle: "solid", outlineWidth: 0 } as const;

/** A text field in a filled box with its label inside, or without one. The box is outlined while typing. */
export function Field({ label, error, style, inputStyle, ref, onFocus, onBlur, ...props }: Omit<TextInputProps, "style"> & {
  label?: string; error?: boolean; style?: StyleProp<ViewStyle>; inputStyle?: StyleProp<TextStyle>; ref?: Ref<TextInputInstance>;
}) {
  const th = useTheme();
  const { start } = useDir();
  const [focused, setFocused] = useState(false);
  return (
    <View style={[{ backgroundColor: th.control, borderRadius: 14, borderWidth: 1.5, borderColor: error ? th.danger : focused ? th.primary : "transparent", paddingVertical: label ? 7 : 4, paddingHorizontal: 13, minWidth: 0 }, style]}>
      {label ? <T muted size={12} numberOfLines={2}>{label}</T> : null}
      <TextInput
        ref={ref}
        accessibilityLabel={label ?? props.placeholder}
        placeholderTextColor={th.muted}
        {...props}
        onFocus={(e) => { setFocused(true); onFocus?.(e); }}
        onBlur={(e) => { setFocused(false); onBlur?.(e); }}
        style={[{ minWidth: 0, fontSize: 16, color: th.text, paddingVertical: label ? 2 : 8, textAlign: start }, bare, inputStyle]}
      />
    </View>
  );
}

/** A search box: magnifier, text, a clear button once something is typed. */
export function SearchField({ value, onChangeText, style, busy, ...props }: Omit<TextInputProps, "style" | "value" | "onChangeText"> & {
  value: string; onChangeText: (v: string) => void; busy?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const th = useTheme();
  const { start } = useDir();
  const labels = useKitLabels();
  const [focused, setFocused] = useState(false);
  return (
    <View style={[{ backgroundColor: th.control, borderRadius: 14, borderWidth: 1.5, borderColor: focused ? th.primary : "transparent", paddingStart: 13, paddingEnd: 4, minHeight: 46, flexDirection: "row", alignItems: "center", gap: 8 }, style]}>
      <Icon name="magnifying-glass" size={20} color={th.muted} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        accessibilityLabel={props.placeholder}
        placeholderTextColor={th.muted}
        returnKeyType="search"
        {...props}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[{ flex: 1, minWidth: 0, fontSize: 16, color: th.text, paddingVertical: 9, textAlign: start }, bare]}
      />
      {busy ? <ActivityIndicator color={th.primary} style={{ marginEnd: 8 }} /> : null}
      {value && !busy ? (
        <Pressable accessibilityRole="button" accessibilityLabel={labels.clear} onPress={() => onChangeText("")} style={{ width: 40, height: 40, alignItems: "center", justifyContent: "center" }}>
          <Icon name="x" size={18} color={th.muted} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** Simple top bar with back button and centered title. */
export function Bar({ title, back = true, onBack, right }: { title?: string; back?: boolean; /** Instead of leaving the screen. */ onBack?: () => void; right?: ReactNode }) {
  const th = useTheme();
  const insets = useSafeAreaInsets();
  const labels = useKitLabels();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingBottom: 8, paddingTop: insets.top + 8, backgroundColor: th.card, borderBottomWidth: 1, borderBottomColor: th.line, minHeight: 56 }}>
      {back ? <IconBtn icon="caret-left" label={labels.back} onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace("/")))} /> : <View style={{ width: 40 }} />}
      <T bold size={17} numberOfLines={2} style={{ flex: 1, textAlign: "center", lineHeight: 21 }}>{title ?? ""}</T>
      {right ?? <View style={{ width: 40 }} />}
    </View>
  );
}

/** A square icon button: grey on a page, white over a photo (`light`), translucent on a header (`onDark`). */
export function IconBtn({ icon, label, onPress, light, onDark }: { icon: IconName; label: string; onPress?: () => void; light?: boolean; onDark?: boolean }) {
  const th = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={4} onPress={onPress} style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 12, flexShrink: 0, alignItems: "center", justifyContent: "center", backgroundColor: onDark ? "rgba(255,255,255,.18)" : light ? "rgba(255,255,255,.95)" : th.control, opacity: pressed ? 0.7 : 1 })}>
      <Icon name={icon} size={20} color={onDark ? "#fff" : th.text} />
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
    <View accessibilityRole={warn ? "alert" : undefined} style={[{ flexDirection: "row", gap: 8, backgroundColor: warn ? th.newOrderBg : th.tint, borderRadius: 14, padding: 12 }, style]}>
      <Icon name={icon} size={18} color={fg} />
      <Text style={{ flex: 1, color: fg, fontSize: 13, lineHeight: 19, textAlign: start }}>{children}</Text>
    </View>
  );
}

export function Empty({ icon, title, text, action }: { icon: IconName; title: string; text?: string; action?: ReactNode }) {
  const th = useTheme();
  return (
    <View style={{ alignItems: "center", paddingVertical: 48, paddingHorizontal: 30, gap: 6 }}>
      <View style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: th.tint, alignItems: "center", justifyContent: "center", marginBottom: 10 }}>
        <Icon name={icon} size={50} weight="duotone" color={th.primary} />
      </View>
      <T bold size={19} style={{ textAlign: "center" }}>{title}</T>
      {text ? <T muted style={{ textAlign: "center", lineHeight: 21 }}>{text}</T> : null}
      {action ? <View style={{ marginTop: 16, alignSelf: "stretch" }}>{action}</View> : null}
    </View>
  );
}

/** Something could not be loaded: says so (`title` when more is known) and offers to try again. */
export function LoadError({ title, onRetry, busy }: { title?: string; onRetry?: () => void; busy?: boolean }) {
  const labels = useKitLabels();
  return <Empty icon="warning-circle" title={title ?? labels.error} action={onRetry ? <Btn kind="secondary" icon="arrows-clockwise" title={labels.retry} loading={busy} onPress={onRetry} /> : undefined} />;
}

export function Loading() {
  const th = useTheme();
  return (
    <View accessibilityRole="progressbar" style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 40 }}>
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
        <Pressable accessibilityRole="button" accessibilityLabel={labels.close} onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,.4)" }]} />
        <View style={{ backgroundColor: th.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: "92%", paddingBottom: insets.bottom + 8, width: "100%", maxWidth: 480, alignSelf: "center" }}>
          <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: "#c3c8c4", alignSelf: "center", marginTop: 8, marginBottom: 10 }} />
          {children}
          {footer ? <View style={{ paddingHorizontal: 18, paddingTop: 12, paddingBottom: 6, borderTopWidth: 1, borderTopColor: th.line }}>{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
