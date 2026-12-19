import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { scanSources } from "../src/scan";
import { ROOT } from "./helpers";

describe("source code", () => {
  it("shows no text that bypasses the dictionaries", () => {
    const findings = scanSources(
      ROOT,
      ["apps/mobile/src", "apps/web/src", "packages/app-kit/src", "packages/maps/src", "packages/shared/src"],
      // Each language's name, month names and currency names, written in each language; the privacy policy,
      // a legal text written in full in Russian and English (other languages are pointed to the English one).
      ["packages/shared/src/i18n.ts", "packages/shared/src/currency.ts", "apps/web/src/legal/privacy.ts"],
    );
    expect(findings.map((f) => `${f.file}:${f.line} ${f.kind} ${JSON.stringify(f.text)}`)).toEqual([]);
  });

  it("catches hardcoded text", () => {
    const dir = mkdtempSync(join(tmpdir(), "i18n-scan-"));
    mkdirSync(join(dir, "src"));
    writeFileSync(
      join(dir, "src/screen.tsx"),
      [
        'export const A = () => <div title="Orders" aria-label={t("ok")}>Hello {x ? "Yes" : t("no")} {t("key")} Shaeen Adolt</div>;',
        'export const B = () => <input placeholder={`Search ${q}`} className="row" />;',
        'const opts = { title: "Заказы", headerTitle: t("x") };',
        'window.confirm("Delete?");',
        'const fine = { kind: "secondary", sign: "؋" };',
      ].join("\n"),
    );
    expect(scanSources(dir, ["src"]).map((f) => `${f.line} ${f.kind} ${f.text}`)).toEqual([
      "1 title= Orders",
      "1 JSX text Hello",
      "1 string in JSX Yes",
      "2 placeholder= Search",
      "3 title: Заказы",
      "3 non-Latin string Заказы",
      "4 window.confirm() Delete?",
    ]);
  });
});
