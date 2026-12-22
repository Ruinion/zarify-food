/** Persian (۰–۹) and Arabic (٠–٩) digits as 0–9: phone keyboards in Dari and Pashto type them. */
export const latinDigits = (s: string): string =>
  s.replace(/[۰-۹٠-٩]/g, (d) => String(d.charCodeAt(0) & 0xf));

/**
 * Countries whose numbers are written with a leading 0 at home (Afghanistan 070 123 4567, Turkey 0532 …) that
 * has no place after the country code. Only countries where no number starts with 0 may be listed.
 */
const TRUNK_ZERO = /^\+(93|90)0+/;

/**
 * A phone number as people type it, in the one form accounts are kept under (E.164): "+93 070 123 4567" and
 * "+۹۳۷۰۱۲۳۴۵۶۷" are both +93701234567. Does not check that the result is a phone number.
 */
export function normalizePhone(input: string): string {
  return latinDigits(input)
    .replace(/[\s().\-\u200e\u200f\u2066-\u2069]/g, "")
    .replace(TRUNK_ZERO, "+$1");
}
