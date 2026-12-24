/** Design tokens taken from the prototype (docs/prototype/Shaeen AdoltFood.html). */
export const THEMES = {
  registan: { primary: "#147A99", primaryDark: "#0D3F66", accent: "#D4A017", tint: "#E5F3F7" }, // default
  emerald: { primary: "#0D7A54", primaryDark: "#0B5E43", accent: "#D4A017", tint: "#E4F4EC" },
  garnet: { primary: "#A3304A", primaryDark: "#6B1C30", accent: "#C9A227", tint: "#F8EAED" },
} as const;
export type ThemeName = keyof typeof THEMES;
export const DEFAULT_THEME: ThemeName = "registan";

/** Text colours keep at least 4.5:1 on every surface they are used on (theme.test.ts checks the pairs). */
export const COLORS = {
  background: "#F4F5F2",
  card: "#FFFFFF",
  text: "#1B1F1D",
  muted: "#5F6763",
  line: "#E7E9E6",
  /** Fill of fields, secondary buttons and unselected options: visible on a card and on the page background. */
  control: "#EBEDE9",
  danger: "#C62F35",
  dangerBg: "#FDECEC",
  success: "#18744A",
  successBg: "#E5F4EC",
  newOrderBg: "#FFF4D6",
  newOrderText: "#8A6400",
  /** Text on the gold accent. */
  onAccent: "#2A1F00",
  /** The accent as text or a thin line on light backgrounds, and on the dark header gradient. */
  accentDark: "#8A6400",
  accentLight: "#F2C94C",
} as const;

export const RADIUS = { card: 18, button: 16, chip: 12, sheet: 24, hero: 26 } as const;

/** 8-point star / Islamic geometric pattern used on hero headers (SVG, white at 13% opacity). */
export const HERO_PATTERN_SVG =
  "<svg xmlns='http://www.w3.org/2000/svg' width='56' height='56' viewBox='0 0 56 56'><g fill='none' stroke='#ffffff' stroke-opacity='.13' stroke-width='1.2'><path d='M28 6l6.4 15.6L50 28l-15.6 6.4L28 50l-6.4-15.6L6 28l15.6-6.4z'/><rect x='16' y='16' width='24' height='24' transform='rotate(45 28 28)'/><rect x='16' y='16' width='24' height='24'/><circle cx='28' cy='28' r='4'/></g></svg>";
