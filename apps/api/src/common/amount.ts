import { z } from "zod";

/** Money in minor units. The largest the database holds (a 32-bit column) is a little over this. */
export const MAX_SUM = 2_000_000_000;
/** One price, fee or limit somebody types in. */
export const amount = z.number().int().min(0).max(1_000_000_000);
/** A payment or a balance, which adds up many of them. */
export const sum = z.number().int().positive().max(MAX_SUM);
/** A place in a list. */
export const position = z.number().int().min(-1_000_000).max(1_000_000);
