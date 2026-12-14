import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";

function files(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) files(path, out);
    else if (name.endsWith(".ts") && !name.endsWith(".test.ts")) out.push(path);
  }
  return out;
}

/** The helpers in apps/api/src/common/http.ts that throw a coded error, and their default codes. */
const THROWERS: Record<string, string | undefined> = { bad: undefined, forbidden: "forbidden", notFound: "not_found" };

/**
 * Error codes the API answers with, by the file that throws them: the codes of `bad()`, `forbidden()`,
 * `notFound()`, of `{ code: "…" }` bodies of exceptions and responses, and of zod validation messages
 * (`.regex(re, "phone_invalid")`), which the web panel shows by their code too.
 */
export function apiErrorCodes(root: string, dir = "apps/api/src"): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  const add = (code: string, file: string) => (out.get(code) ?? out.set(code, new Set()).get(code)!).add(file);
  for (const path of files(join(root, dir))) {
    const file = relative(root, path);
    const src = ts.createSourceFile(path, readFileSync(path, "utf8"), ts.ScriptTarget.Latest, true);
    const visit = (n: ts.Node) => {
      if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text in THROWERS) {
        const a = n.arguments[0];
        const code = a && ts.isStringLiteral(a) ? a.text : THROWERS[n.expression.text];
        if (code) add(code, file);
      }
      // { code: "…" } in `new SomethingException({...})` or `res.json({...})`.
      if (ts.isPropertyAssignment(n) && n.name.getText() === "code" && ts.isStringLiteral(n.initializer) && ts.isObjectLiteralExpression(n.parent)) {
        const owner = n.parent.parent;
        const thrown = ts.isNewExpression(owner) && /Exception$/.test(owner.expression.getText());
        const answered = ts.isCallExpression(owner) && ts.isPropertyAccessExpression(owner.expression) && owner.expression.name.text === "json";
        if (thrown || answered) add(n.initializer.text, file);
      }
      // z.string().regex(/…/, "phone_invalid")
      if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && n.expression.name.text === "regex") {
        const m = n.arguments[1];
        if (m && ts.isStringLiteral(m)) add(m.text, file);
      }
      n.forEachChild(visit);
    };
    visit(src);
  }
  return out;
}
