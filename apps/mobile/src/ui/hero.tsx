import { useIsFocused } from "expo-router";
import { StatusBar } from "expo-status-bar";
import type { ReactNode } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PatternBg, useTheme } from "@zarify/app-kit";

/**
 * The patterned header at the top of a screen, under the phone's status bar, whose clock and icons
 * turn white while the screen is the open one (the rest of the app has them dark).
 */
export function Hero({ children, compact }: { children: ReactNode; /** Less room at the bottom. */ compact?: boolean }) {
  const th = useTheme();
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  return (
    <View style={{ paddingTop: insets.top + 12, paddingBottom: compact ? 14 : 18, paddingHorizontal: 16 }}>
      {focused ? <StatusBar style="light" /> : null}
      <View style={{ position: "absolute", top: 0, bottom: 0, start: 0, end: 0, borderBottomLeftRadius: th.radius.hero, borderBottomRightRadius: th.radius.hero, overflow: "hidden" }}>
        <PatternBg />
      </View>
      {children}
    </View>
  );
}
