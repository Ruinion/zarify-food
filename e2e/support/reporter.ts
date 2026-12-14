import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { FullConfig, FullResult, Reporter, Suite, TestCase, TestResult } from "@playwright/test/reporter";
import { LOCALES } from "@zarify/shared";

/**
 * Translation coverage: a table of every screen (rows) in every language (columns), printed at the end of
 * the run and written to .cache/translation-coverage.md.
 */
export default class CoverageReporter implements Reporter {
  private readonly rows = new Map<string, Map<string, string>>();

  /** Rows in the order the specs list the screens, whatever order the tests finish in. */
  onBegin(_config: FullConfig, suite: Suite) {
    for (const test of suite.allTests()) {
      const cell = this.cell(test);
      if (cell && !this.rows.has(cell.row)) this.rows.set(cell.row, new Map());
    }
  }

  onTestEnd(test: TestCase, result: TestResult) {
    const cell = this.cell(test);
    if (!cell) return;
    const mark = result.status === "passed" ? "✓" : result.status === "skipped" ? "–" : "✗";
    (this.rows.get(cell.row) ?? this.rows.set(cell.row, new Map()).get(cell.row)!).set(cell.locale, mark);
  }

  private cell(test: TestCase) {
    const m = /^(.*) \[(\w+)\]$/.exec(test.title);
    if (!m) return null;
    const project = test.parent.project()?.name ?? "";
    return { row: `${project === "phone" ? "Phone app" : "Web panel"} · ${m[1]}`, locale: m[2]! };
  }

  onEnd(result: FullResult) {
    for (const [row, r] of this.rows) if (!r.size) this.rows.delete(row);
    if (!this.rows.size) return;
    const cells = [...this.rows.values()].flatMap((r) => [...r.values()]);
    const passed = cells.filter((c) => c === "✓").length;
    const lines = [
      `# Translation coverage (${result.status})`,
      "",
      `${this.rows.size} screens × ${LOCALES.length} languages: ${passed} of ${cells.length} checks passed.`,
      "",
      `| Screen | ${LOCALES.join(" | ")} |`,
      `|---|${LOCALES.map(() => ":-:").join("|")}|`,
      ...[...this.rows].map(([row, r]) => `| ${row} | ${LOCALES.map((l) => r.get(l) ?? " ").join(" | ")} |`),
    ];
    const dir = join(__dirname, "../.cache");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "translation-coverage.md"), lines.join("\n") + "\n");
    console.log("\n" + lines.join("\n"));
  }
}
