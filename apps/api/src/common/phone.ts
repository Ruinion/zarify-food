import { normalizePhone } from "@zarify/shared";
import { z } from "zod";

/** A phone number in a request, normalized (see normalizePhone) and then E.164: + and 8–15 digits. */
export const phone = z
  .string()
  .transform(normalizePhone)
  .pipe(z.string().regex(/^\+[1-9]\d{7,14}$/, "phone_invalid"));
