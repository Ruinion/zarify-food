import type { CSSProperties } from "react";
import { FLIP_IN_RTL, type IconName, type IconWeight, iconParts, STROKE_WIDTH, VIEWBOX } from "./index";

export type { IconName, IconWeight } from "./index";

/**
 * An icon in a web page, coloured by the text colour (`currentColor`), 1.15em by default so it sits in a line of text.
 * Directional icons get the `icon-flip` class: mirror them in right-to-left pages with
 * `[dir="rtl"] .icon-flip { transform: scaleX(-1) }`.
 * Decorative unless `label` is given.
 */
export function Icon({ name, size = "1.15em", weight = "regular", label, className, style }: {
  name: IconName; size?: number | string; weight?: IconWeight; label?: string; className?: string; style?: CSSProperties;
}) {
  const cls = ["icon", FLIP_IN_RTL.has(name) ? "icon-flip" : "", className ?? ""].filter(Boolean).join(" ");
  return (
    <svg viewBox={VIEWBOX} width={size} height={size} className={cls} style={style} focusable="false" {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}>
      {iconParts(name, weight).map((p, i) => (
        <path
          key={i}
          d={p.d}
          fill={p.fill ? "currentColor" : "none"}
          fillOpacity={p.opacity}
          {...(p.stroke ? { stroke: "currentColor", strokeWidth: STROKE_WIDTH, strokeLinecap: "round" as const, strokeLinejoin: "round" as const } : {})}
        />
      ))}
    </svg>
  );
}
