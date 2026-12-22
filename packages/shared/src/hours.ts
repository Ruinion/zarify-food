/**
 * Opening hours: intervals per weekday in the venue's local time, e.g.
 * `{ fri: [["08:00", "12:30"], ["13:30", "23:00"]] }`. A day with no intervals is closed.
 * An interval may pass midnight (`["18:00", "02:00"]`): the part after midnight counts for the next day.
 * `null` hours means "always open" (the manual open/closed switch still applies).
 */
export const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
export type Weekday = (typeof WEEKDAYS)[number];
export type Interval = [string, string];
export type WeeklyHours = Record<Weekday, Interval[]>;

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
export const isTime = (s: string) => TIME.test(s);
const minutes = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));

/** Accepts the current format and the early seed format `{ daily, fri_break }`; anything else → null. */
export function normalizeHours(raw: unknown): WeeklyHours | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const valid = (v: unknown): v is Interval[] =>
    Array.isArray(v) && v.every((i) => Array.isArray(i) && i.length === 2 && isTime(String(i[0])) && isTime(String(i[1])));
  if (WEEKDAYS.some((d) => d in r)) {
    return Object.fromEntries(WEEKDAYS.map((d) => [d, valid(r[d]) ? r[d] : []])) as WeeklyHours;
  }
  if (valid(r.daily)) {
    const out = Object.fromEntries(WEEKDAYS.map((d) => [d, r.daily as Interval[]])) as WeeklyHours;
    const brk = r.fri_break as string[] | undefined;
    if (Array.isArray(brk) && brk.length === 2 && isTime(brk[0]!) && isTime(brk[1]!)) out.fri = splitBy(out.fri, [brk[0]!, brk[1]!]);
    return out;
  }
  return null;
}

/** Remove a break (e.g. Friday prayer) from a day's intervals. */
function splitBy(day: Interval[], [from, to]: Interval): Interval[] {
  const out: Interval[] = [];
  for (const [a, b] of day) {
    const end = minutes(b) <= minutes(a) ? 24 * 60 : minutes(b);
    if (minutes(to) <= minutes(a) || minutes(from) >= end) out.push([a, b]);
    else {
      if (minutes(from) > minutes(a)) out.push([a, from]);
      if (minutes(to) < end) out.push([to, b]);
    }
  }
  return out;
}

/** Problems with hours entered by a venue: bad time format, empty or overlapping intervals (also past midnight). */
export function validateHours(h: WeeklyHours): string | null {
  const DAY = 24 * 60;
  const all: { from: number; to: number }[] = [];
  for (const [n, d] of WEEKDAYS.entries()) {
    const day = h[d] ?? [];
    for (const [a, b] of day) if (!isTime(a) || !isTime(b) || a === b) return "hours_invalid";
    // Minutes since the week began; an end at or before its start is on the next day.
    for (const [a, b] of day) all.push({ from: n * DAY + minutes(a), to: n * DAY + minutes(b) + (minutes(b) <= minutes(a) ? DAY : 0) });
  }
  all.sort((x, y) => x.from - y.from);
  // Each against the one after it, and the week's last against its first.
  for (const [i, x] of all.entries()) {
    const next = all[i + 1] ?? { from: all[0]!.from + 7 * DAY };
    if (next.from < x.to) return "hours_overlap";
  }
  return null;
}

/** Weekday and "HH:MM" of a moment in an IANA time zone. */
export function localTime(at: Date, timeZone: string): { day: Weekday; time: string } {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(at);
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  return { day: get("weekday").toLowerCase().slice(0, 3) as Weekday, time: `${get("hour")}:${get("minute")}` };
}

/** Is the venue open at `day` + `time` (local)? Considers intervals that started the day before and pass midnight. */
export function isOpenAt(hours: WeeklyHours | null, day: Weekday, time: string): boolean {
  if (!hours) return true;
  const t = minutes(time);
  const prev = WEEKDAYS[(WEEKDAYS.indexOf(day) + 6) % 7]!;
  for (const [a, b] of hours[day] ?? []) {
    const s = minutes(a);
    const e = minutes(b);
    if (e > s ? t >= s && t < e : t >= s) return true;
  }
  for (const [a, b] of hours[prev] ?? []) if (minutes(b) <= minutes(a) && t < minutes(b)) return true;
  return false;
}

/** An hour a customer may choose for their order; `label` is in the venue's local time, "14:00–15:00". */
export interface OrderSlot {
  from: string;
  to: string;
  label: string;
}

/** The API refuses an order for sooner than this. */
export const MIN_SCHEDULE_MINUTES = 30;
/** Slots are offered a little earlier than that, to leave time to finish the order. */
const SLOT_LEAD_MINUTES = MIN_SCHEDULE_MINUTES + 15;

/** Full local hours of the next `hours` hours that start while the venue is open and far enough ahead. */
export function orderSlots(hours: WeeklyHours | null, timeZone: string, now = new Date(), ahead = 8): OrderSlot[] {
  const minute = Math.floor(now.getTime() / 60_000);
  const next = minute + 60 - (minutes(localTime(now, timeZone).time) % 60);
  const at = (m: number) => new Date(m * 60_000);
  return Array.from({ length: ahead }, (_, i) => next + i * 60)
    .filter((m) => m * 60_000 - now.getTime() >= SLOT_LEAD_MINUTES * 60_000 && isOpenNow(hours, timeZone, at(m)))
    .map((m) => ({ from: at(m).toISOString(), to: at(m + 60).toISOString(), label: `${localTime(at(m), timeZone).time}–${localTime(at(m + 60), timeZone).time}` }));
}

export function isOpenNow(hours: WeeklyHours | null, timeZone: string, at = new Date()): boolean {
  const { day, time } = localTime(at, timeZone);
  return isOpenAt(hours, day, time);
}
