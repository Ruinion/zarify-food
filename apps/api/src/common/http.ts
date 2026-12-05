import { BadRequestException, ForbiddenException, NotFoundException } from "@nestjs/common";
import type { z } from "zod";

/** Validate a request body/query with zod; errors become 400 with field details. */
export function parse<S extends z.ZodType>(schema: S, data: unknown): z.infer<S> {
  const r = schema.safeParse(data);
  if (!r.success) {
    throw new BadRequestException({
      code: "validation_error",
      issues: r.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    });
  }
  return r.data;
}

/** API errors carry a stable machine-readable `code` that the apps translate. */
export const bad = (code: string, extra: Record<string, unknown> = {}) => new BadRequestException({ code, ...extra });
export const forbidden = (code = "forbidden") => new ForbiddenException({ code });
export const notFound = (code = "not_found") => new NotFoundException({ code });
