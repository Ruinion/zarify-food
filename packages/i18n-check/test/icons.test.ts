import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LOCALES } from "@zarify/shared";
import { PICTURE_CHAR, scanPictures } from "../src/scan";
import { loadDicts, ROOT } from "./helpers";

const DICTS = ["apps/mobile/src/i18n", "apps/mobile/src/i18n/courier", "apps/mobile/src/i18n/partner", "apps/web/src/i18n", "apps/web/src/i18n/partner"];

/** Every text of a dictionary with its key. */
function entries(d: unknown, prefix = ""): [string, string][] {
  if (typeof d === "string") return [[prefix, d]];
  if (Array.isArray(d)) return d.flatMap((v, i) => entries(v, `${prefix}[${i}]`));
  if (d && typeof d === "object") return Object.entries(d).flatMap(([k, v]) => entries(v, prefix ? `${prefix}.${k}` : k));
  return [];
}

describe("icons", () => {
  it("are drawn, not typed: no emoji or symbol characters in the apps' code", () => {
    const found = scanPictures(ROOT, ["apps/mobile/src", "apps/web/src", "packages/app-kit/src", "packages/maps/src"]);
    expect(found.map((f) => `${f.file}:${f.line} ${JSON.stringify(f.text)}`)).toEqual([]);
  });

  it("are not part of the translations either, apart from naming the heart button in a sentence", async () => {
    const found: string[] = [];
    for (const dir of DICTS) {
      const dicts = await loadDicts(dir);
      for (const l of LOCALES) {
        for (const [key, text] of entries(dicts[l])) {
          const rest = key === "favorites.emptyHint" ? text.replace("♡", "") : text;
          if (PICTURE_CHAR.test(rest)) found.push(`${dir}/${l} ${key}: ${text}`);
        }
      }
    }
    expect(found).toEqual([]);
  });

  it("catches emoji, stars, ticks and arrows, but not comments or plain punctuation", () => {
    const dir = mkdtempSync(join(tmpdir(), "icon-scan-"));
    mkdirSync(join(dir, "src"));
    writeFileSync(
      join(dir, "src/screen.tsx"),
      [
        "// venue → customer, № 5 × 2",
        'export const A = () => <T>🛵 {t("x")}</T>;',
        'const b = { title: `★ ${r}`, ok: "✓", back: "‹", up: "↑" };',
        'const fine = "№ 5 · 2 × 3 − 1 — ok";',
      ].join("\n"),
    );
    expect(scanPictures(dir, ["src"]).map((f) => `${f.line} ${f.text}`)).toEqual(["2 🛵", "3 ★", "3 ✓", "3 ‹", "3 ↑"]);
  });
});

describe("icon set", () => {
  it("bundles only icons the apps use", () => {
    const glyphs = readFileSync(join(ROOT, "packages/icons/src/glyphs.ts"), "utf8");
    const names = JSON.parse(/ICON_NAMES = (\[.*?\]) as const/.exec(glyphs)![1]!) as string[];
    const code = ["apps/mobile/src", "apps/web/src", "packages/app-kit/src", "packages/maps/src"].map((d) => sourceText(join(ROOT, d))).join("\n");
    expect(names.filter((n) => !code.includes(`"${n}"`))).toEqual([]);
  });
});

/** All TypeScript under `dir`, as one string. */
function sourceText(dir: string): string {
  return readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((f) => /\.tsx?$/.test(f) && !f.includes("node_modules"))
    .map((f) => readFileSync(join(dir, f), "utf8"))
    .join("\n");
}
