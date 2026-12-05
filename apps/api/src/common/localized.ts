import type { Prisma } from "@prisma/client";
import { z } from "zod";

/** Text in the four languages; Russian is required, the others fall back to it. */
export const localized = z.object({
  ru: z.string().trim().min(1).max(200),
  en: z.string().trim().max(200).optional(),
  uz: z.string().trim().max(200).optional(),
  fa: z.string().trim().max(200).optional(),
});

/** Drops empty translations so the apps fall back to Russian. */
export const clean = (t: z.infer<typeof localized>) => Object.fromEntries(Object.entries(t).filter(([, v]) => v)) as Prisma.InputJsonObject;
