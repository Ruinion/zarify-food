import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";
import { SAME_EVERYWHERE } from "./rules";

/** Props and fields a person reads: their string values must come from a dictionary. */
const VISIBLE = new Set([
  "placeholder",
  "title",
  "alt",
  "label",
  "aria-label",
  "aria-placeholder",
  "aria-description",
  "aria-roledescription",
  "aria-valuetext",
  "accessibilityLabel",
  "accessibilityHint",
  "headerTitle",
  "headerBackTitle",
  "tabBarLabel",
  "tooltip",
  "hint",
  "subtitle",
  "message",
  "description",
  "emptyText",
  "confirmText",
  "cancelText",
]);

/** Functions that show their text arguments to a person. */
const SHOWS_TEXT = /^(window\.)?(alert|confirm|prompt)$|^Alert\.(alert|prompt)$|^toast(\.\w+)?$/;

/** Text allowed in source: the brand, also as the wordmark's two parts (`Shaeen<Text> Adolt</Text>`). */
const ALLOWED = new Set([...SAME_EVERYWHERE, "Shaeen", "Adolt"]);

export type Finding = { file: string; line: number; kind: string; text: string };

function files(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      if (!/^(node_modules|i18n|\.next|dist|\.expo)$/.test(name)) files(path, out);
    } else if (/\.tsx?$/.test(name) && !/\.(test|spec)\.tsx?$|\.d\.ts$/.test(name)) out.push(path);
  }
  return out;
}

/** A letter of a script people read (not a symbol such as ℹ). */
const WORD_LETTER = /(?=\p{L})[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Arabic}]/u;
/** A Cyrillic or Arabic letter (not a sign such as ؋). */
const NON_LATIN_LETTER = /(?=\p{L})[\p{Script=Cyrillic}\p{Script=Arabic}]/u;

const isText = (s: string) => WORD_LETTER.test(s) && !ALLOWED.has(s.trim());
const isStringNode = (n: ts.Node): n is ts.StringLiteral | ts.NoSubstitutionTemplateLiteral => ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n);

/** Template pieces and string literals inside `n` that would be shown as they are (not keys passed to a call). */
function shownStrings(n: ts.Node, out: ts.Node[] = []): ts.Node[] {
  if (isStringNode(n) || ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n)) out.push(n);
  // t("key"), fn("x"), obj["key"], a === "b", JSX attributes inside are not shown text.
  if (ts.isCallExpression(n) || ts.isElementAccessExpression(n) || ts.isJsxAttribute(n)) return out;
  if (ts.isBinaryExpression(n) && /^[!=]==?$/.test(n.operatorToken.getText())) return out;
  n.forEachChild((c) => void shownStrings(c, out));
  return out;
}

/**
 * Text that a person would see and that does not come from a dictionary: JSX text, string literals shown
 * in JSX or in props such as `placeholder`, `title` and `accessibilityLabel`, in `alert()`/`confirm()`, and
 * any string in Cyrillic or Arabic script outside the dictionaries (`i18n/` folders).
 * `allowFiles` lists files that may hold non-Latin strings, e.g. the languages' own names.
 */
export function scanSources(root: string, dirs: string[], allowFiles: string[] = []): Finding[] {
  const out: Finding[] = [];
  for (const path of dirs.flatMap((d) => files(join(root, d)))) {
    const file = relative(root, path);
    const src = ts.createSourceFile(path, readFileSync(path, "utf8"), ts.ScriptTarget.Latest, true, path.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const add = (n: ts.Node, kind: string, text: string) => out.push({ file, line: src.getLineAndCharacterOfPosition(n.getStart()).line + 1, kind, text: text.trim().slice(0, 80) });
    const visit = (n: ts.Node) => {
      if (ts.isJsxText(n) && isText(n.text)) add(n, "JSX text", n.text);
      else if ((isStringNode(n) || ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n)) && NON_LATIN_LETTER.test(n.text) && !allowFiles.includes(file))
        add(n, "non-Latin string", n.text);
      else if (ts.isJsxExpression(n) && n.expression && (ts.isJsxElement(n.parent) || ts.isJsxFragment(n.parent))) {
        for (const s of shownStrings(n.expression)) if (isText((s as ts.StringLiteral).text)) add(s, "string in JSX", (s as ts.StringLiteral).text);
      } else if (ts.isJsxAttribute(n) && VISIBLE.has(n.name.getText()) && n.initializer) {
        const strings = isStringNode(n.initializer) ? [n.initializer] : ts.isJsxExpression(n.initializer) && n.initializer.expression ? shownStrings(n.initializer.expression) : [];
        for (const s of strings) if (isText((s as ts.StringLiteral).text)) add(s, `${n.name.getText()}=`, (s as ts.StringLiteral).text);
      } else if (ts.isPropertyAssignment(n) && VISIBLE.has(n.name.getText().replace(/["']/g, ""))) {
        for (const s of shownStrings(n.initializer)) if (isText((s as ts.StringLiteral).text)) add(s, `${n.name.getText()}:`, (s as ts.StringLiteral).text);
      } else if (ts.isCallExpression(n) && SHOWS_TEXT.test(n.expression.getText())) {
        for (const a of n.arguments) for (const s of shownStrings(a)) if (isText((s as ts.StringLiteral).text)) add(s, `${n.expression.getText()}()`, (s as ts.StringLiteral).text);
      }
      n.forEachChild(visit);
    };
    visit(src);
  }
  return out;
}

/**
 * Emoji and symbol characters used as pictures (🛵, ★, ✓, ‹, ↑…). The apps draw icons from @zarify/icons instead:
 * emoji look different on every phone and arrows do not turn round in Farsi.
 */
export const PICTURE_CHAR = /[\p{Extended_Pictographic}‹›←-⇿⌀-⏿■-➿⬀-⯿]/u;

/** Strings and JSX text in `dirs` that hold a picture character (comments are not looked at). */
export function scanPictures(root: string, dirs: string[]): Finding[] {
  const out: Finding[] = [];
  for (const path of dirs.flatMap((d) => files(join(root, d)))) {
    const file = relative(root, path);
    const src = ts.createSourceFile(path, readFileSync(path, "utf8"), ts.ScriptTarget.Latest, true, path.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const visit = (n: ts.Node) => {
      if ((isStringNode(n) || ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n) || ts.isJsxText(n)) && PICTURE_CHAR.test(n.text)) {
        out.push({ file, line: src.getLineAndCharacterOfPosition(n.getStart()).line + 1, kind: "picture", text: n.text.trim().slice(0, 80) });
      }
      n.forEachChild(visit);
    };
    visit(src);
  }
  return out;
}
