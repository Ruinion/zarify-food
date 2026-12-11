import { readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { LOCALES, type Locale } from "@zarify/shared";
import { MESSAGES } from "../../../apps/api/src/push/messages";
import mobileRu from "../../../apps/mobile/src/i18n/ru";
import webRu from "../../../apps/web/src/i18n/ru";
import { apiErrorCodes } from "../src/api-codes";
import { dictProblems } from "../src/rules";
import { ROOT } from "./helpers";

describe("push notifications", () => {
  it("have a title and a body in every language", () => {
    const dicts = Object.fromEntries(
      LOCALES.map((l) => [l, Object.fromEntries(Object.entries(MESSAGES).map(([kind, m]) => [kind, { title: m.title[l], body: m.body[l] }]))]),
    ) as Record<Locale, unknown>;
    expect(dictProblems(dicts)).toEqual([]);
  });
});

/** `METHOD /path` of every change an admin can make, as the audit log records it. */
function adminChanges(): string[] {
  const out: string[] = [];
  for (const file of ["apps/api/src/admin/admin.controller.ts", "apps/api/src/admin/admin-manage.controller.ts", "apps/api/src/admin/admin-couriers.controller.ts", "apps/api/src/admin/admin-applications.controller.ts"]) {
    const src = ts.createSourceFile(file, readFileSync(join(ROOT, file), "utf8"), ts.ScriptTarget.Latest, true);
    const arg = (d: ts.Decorator) => {
      const call = d.expression as ts.CallExpression;
      const a = call.arguments[0];
      return a && ts.isStringLiteral(a) ? a.text : "";
    };
    const name = (d: ts.Decorator) => ((d.expression as ts.CallExpression).expression as ts.Identifier).text;
    src.forEachChild((cls) => {
      if (!ts.isClassDeclaration(cls)) return;
      const decorators = ts.getDecorators(cls) ?? [];
      const controller = decorators.find((d) => name(d) === "Controller");
      if (!controller || !decorators.some((d) => name(d) === "UseInterceptors" && d.getText().includes("AuditInterceptor"))) return;
      for (const m of cls.members) {
        for (const d of (ts.canHaveDecorators(m) && ts.getDecorators(m)) || []) {
          const method = name(d);
          if (["Post", "Put", "Patch", "Delete"].includes(method)) out.push(`${method.toUpperCase()} ${["", arg(controller), arg(d)].filter((p, i) => i === 0 || p).join("/")}`);
        }
      }
    });
  }
  return out.sort();
}

describe("audit log", () => {
  it("names every change an admin can make", () => {
    const changes = adminChanges();
    expect(changes.length).toBeGreaterThan(10);
    const named = Object.keys(webRu.audit.actions);
    expect(changes.filter((c) => !named.includes(c))).toEqual([]);
  });
});

describe("API errors", () => {
  const codes = apiErrorCodes(ROOT);
  /** Codes some endpoint outside `dirs` can answer with. */
  const outside = (...dirs: string[]) => [...codes].filter(([, files]) => [...files].some((f) => !dirs.some((d) => f.startsWith(`apps/api/src/${d}/`)))).map(([c]) => c);

  it("are machine-readable codes", () => {
    expect(codes.size).toBeGreaterThan(50);
    expect([...codes.keys()].filter((c) => !/^[a-z][a-z0-9_]*$/.test(c))).toEqual([]);
  });

  it("each have a message in the web admin and venue panel", () => {
    // The courier and push-token endpoints serve only the phone app.
    expect(outside("courier", "push").filter((c) => !(c in webRu.errors))).toEqual([]);
  });

  it("each have a message in the phone app", () => {
    // Admin endpoints serve only the web admin.
    expect(outside("admin").filter((c) => !(c in mobileRu.errors))).toEqual([]);
  });
});
