import type { Prisma } from "@prisma/client";
import { LOCALES } from "@zarify/shared";
import { z } from "zod";

const optional = z.string().trim().max(200).optional();

/** Text in every UI language; Russian is required, the others fall back to it. */
export const localized = z.object({
  ru: z.string().trim().min(1).max(200),
  ...(Object.fromEntries(LOCALES.filter((l) => l !== "ru").map((l) => [l, optional])) as Record<Exclude<(typeof LOCALES)[number], "ru">, typeof optional>),
});

/** Drops empty translations so the apps fall back to Russian. */
export const clean = (t: z.infer<typeof localized>) => Object.fromEntries(Object.entries(t).filter(([, v]) => v)) as Prisma.InputJsonObject;
