import type { ColorValue, StyleProp, ViewStyle } from "react-native";
import Svg, { Path } from "react-native-svg";
import { type IconName, type IconWeight, iconParts, STROKE_WIDTH, VIEWBOX } from "./index";

export type { IconName, IconWeight } from "./index";

/** An icon in React Native (react-native-svg; also on the web build). Mirror directional icons in RTL with `flip`. */
export function Icon({ name, size = 22, color = "#000", weight = "regular", flip, label, style }: {
  name: IconName; size?: number; color?: ColorValue; weight?: IconWeight; flip?: boolean; label?: string; style?: StyleProp<ViewStyle>;
}) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox={VIEWBOX}
      style={[{ flexShrink: 0 }, flip ? { transform: [{ scaleX: -1 }] } : null, style]}
      accessible={!!label}
      accessibilityLabel={label}
      accessibilityElementsHidden={!label}
      importantForAccessibility={label ? "yes" : "no-hide-descendants"}
      pointerEvents="none"
    >
      {iconParts(name, weight).map((p, i) => (
        <Path
          key={i}
          d={p.d}
          fill={p.fill ? color : "none"}
          fillOpacity={p.opacity}
          stroke={p.stroke ? color : undefined}
          strokeWidth={p.stroke ? STROKE_WIDTH : undefined}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </Svg>
  );
}
