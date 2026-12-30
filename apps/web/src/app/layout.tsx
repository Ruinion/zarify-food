import type { Metadata } from "next";
import type { CSSProperties, ReactNode } from "react";
import { DEFAULT_THEME, THEMES, COLORS } from "@zarify/shared";
import { Providers } from "./providers";
import "./globals.css";

export const metadata: Metadata = { title: "Shaeen Adolt", robots: { index: false } };

const theme = THEMES[DEFAULT_THEME];
// Design tokens from @zarify/shared, so web and mobile use the same colours.
const vars = {
  "--primary": theme.primary,
  "--primary-dark": theme.primaryDark,
  "--accent": theme.accent,
  "--tint": theme.tint,
  "--bg": COLORS.background,
  "--card": COLORS.card,
  "--text": COLORS.text,
  "--muted": COLORS.muted,
  "--line": COLORS.line,
  "--control": COLORS.control,
  "--danger": COLORS.danger,
  "--danger-bg": COLORS.dangerBg,
  "--success": COLORS.success,
  "--success-bg": COLORS.successBg,
  "--on-accent": COLORS.onAccent,
  "--accent-light": COLORS.accentLight,
  "--new-bg": COLORS.newOrderBg,
  "--new-text": COLORS.newOrderText,
} as CSSProperties;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ru" style={vars} suppressHydrationWarning>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
