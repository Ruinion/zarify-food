import { readdirSync } from "node:fs";
import { join } from "node:path";
import { LOCALES, type Locale } from "@zarify/shared";

export const ROOT = join(__dirname, "../../..");

/** The default exports of `<dir>/<locale>.ts` for every language. */
export async function loadDicts(dir: string): Promise<Record<Locale, unknown>> {
  const entries = await Promise.all(LOCALES.map(async (l) => [l, ((await import(join(ROOT, dir, `${l}.ts`))) as { default: unknown }).default] as const));
  return Object.fromEntries(entries) as Record<Locale, unknown>;
}

/** Languages that have a file in `dir`. */
export const localeFiles = (dir: string, ext = ".ts") =>
  readdirSync(join(ROOT, dir))
    .filter((f) => f.endsWith(ext))
    .map((f) => f.slice(0, -ext.length))
    .sort();
