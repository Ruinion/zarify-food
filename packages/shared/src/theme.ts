/** Design tokens taken from the prototype (docs/prototype/Shaeen AdoltFood.html). */
export const THEMES = {
  registan: { primary: "#147A99", primaryDark: "#0D3F66", accent: "#D4A017", tint: "#E5F3F7" }, // default
  emerald: { primary: "#0F8A5F", primaryDark: "#0B5E43", accent: "#D4A017", tint: "#E5F3F7" },
  garnet: { primary: "#A3304A", primaryDark: "#6B1C30", accent: "#C9A227", tint: "#F8EAED" },
} as const;
export type ThemeName = keyof typeof THEMES;
export const DEFAULT_THEME: ThemeName = "registan";

export const COLORS = {
  background: "#F4F5F2",
  card: "#FFFFFF",
  text: "#1B1F1D",
  muted: "#7A827E",
  line: "#E7E9E6",
  danger: "#E5484D",
  newOrderBg: "#FFF4D6",
  newOrderText: "#8A6400",
} as const;

export const RADIUS = { card: 18, button: 16, chip: 12, sheet: 24, hero: 26 } as const;

/** 8-point star / Islamic geometric pattern used on hero headers (SVG, white at 13% opacity). */
export const HERO_PATTERN_SVG =
  "<svg xmlns='http://www.w3.org/2000/svg' width='56' height='56' viewBox='0 0 56 56'><g fill='none' stroke='#ffffff' stroke-opacity='.13' stroke-width='1.2'><path d='M28 6l6.4 15.6L50 28l-15.6 6.4L28 50l-6.4-15.6L6 28l15.6-6.4z'/><rect x='16' y='16' width='24' height='24' transform='rotate(45 28 28)'/><rect x='16' y='16' width='24' height='24'/><circle cx='28' cy='28' r='4'/></g></svg>";
