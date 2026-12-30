import { describe, expect, it } from "vitest";
import { COLORS, THEMES } from "./theme.js";

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** WCAG AA for normal text. */
const AA = 4.5;
const { background, card, control, text, muted, line } = COLORS;

describe("text contrast", () => {
  it.each([
    ["text on page", text, background],
    ["muted on page", muted, background],
    ["muted on card", muted, card],
    ["muted on controls", muted, control],
    ["muted on disabled buttons", muted, line],
    ["danger on card", COLORS.danger, card],
    ["danger on page", COLORS.danger, background],
    ["danger on its tint", COLORS.danger, COLORS.dangerBg],
    ["success on card", COLORS.success, card],
    ["success on its tint", COLORS.success, COLORS.successBg],
    ["warning on its tint", COLORS.newOrderText, COLORS.newOrderBg],
    ["dark accent on card", COLORS.accentDark, card],
    ["dark accent on page", COLORS.accentDark, background],
  ])("%s", (_, fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(AA);
  });

  it.each(Object.entries(THEMES))("theme %s", (_, th) => {
    expect(contrast("#FFFFFF", th.primary)).toBeGreaterThanOrEqual(AA); // buttons, header text
    expect(contrast(th.primary, card)).toBeGreaterThanOrEqual(AA); // links
    expect(contrast(th.primaryDark, th.tint)).toBeGreaterThanOrEqual(AA); // selected options, hints
    expect(contrast(muted, th.tint)).toBeGreaterThanOrEqual(AA);
    expect(contrast(COLORS.onAccent, th.accent)).toBeGreaterThanOrEqual(AA); // promo tags
    expect(contrast(COLORS.accentLight, th.primary)).toBeGreaterThanOrEqual(3); // logo and icons on headers
  });
});
