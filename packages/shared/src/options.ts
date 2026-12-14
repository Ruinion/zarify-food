/**
 * Menu add-ons: choices on a dish, such as its size or extra toppings. A dish has groups of options;
 * the customer picks at least `min` and at most `max` options in each group, and each option's price
 * adds to the dish's. Only dishes sold by the piece have them.
 */

export const MAX_OPTION_GROUPS = 8;
export const MAX_GROUP_OPTIONS = 20;

export interface OptionLike {
  id: string;
  price: number;
  available: boolean;
}

export interface OptionGroupLike<O extends OptionLike = OptionLike> {
  id: string;
  min: number;
  max: number;
  options: O[];
}

export type OptionsError = "options_invalid" | "options_required" | "option_unavailable";

export type OptionsCheck<G extends OptionGroupLike> =
  | { ok: true; chosen: { group: G; option: G["options"][number] }[]; price: number }
  | { ok: false; code: OptionsError; groupId?: string; optionId?: string };

/** Whether a group's limits make sense: 0 ≤ min ≤ max, at least one pick allowed, and enough options to pick from. */
export function validOptionGroup(g: { min: number; max: number; options: unknown[] }): boolean {
  const n = g.options.length;
  return Number.isInteger(g.min) && Number.isInteger(g.max) && g.min >= 0 && g.max >= 1 && g.min <= g.max && n >= 1 && g.max <= n;
}

/**
 * Check the options a customer chose for a dish against its groups. The chosen options come back in
 * the menu's order (groups, then options), whatever order the ids were sent in.
 */
export function checkOptions<G extends OptionGroupLike>(groups: G[], ids: readonly string[]): OptionsCheck<G> {
  const wanted = new Set(ids);
  if (wanted.size !== ids.length) return { ok: false, code: "options_invalid" };
  const chosen: { group: G; option: G["options"][number] }[] = [];
  for (const group of groups) {
    const picked = group.options.filter((o) => wanted.has(o.id));
    for (const o of picked) {
      if (!o.available) return { ok: false, code: "option_unavailable", groupId: group.id, optionId: o.id };
      wanted.delete(o.id);
      chosen.push({ group, option: o });
    }
    if (picked.length > group.max) return { ok: false, code: "options_invalid", groupId: group.id };
    if (picked.length < group.min) return { ok: false, code: "options_required", groupId: group.id };
  }
  // An id that is in no group of this dish.
  if (wanted.size) return { ok: false, code: "options_invalid", optionId: [...wanted][0] };
  return { ok: true, chosen, price: optionsPrice(chosen.map((c) => c.option)) };
}

/** What the options add to one dish's price. */
export function optionsPrice(options: readonly { price: number }[]): number {
  return options.reduce((a, o) => a + o.price, 0);
}

/** A cart line: the same dish with other options is another line. */
export function cartLineKey(menuItemId: string, optionIds: readonly string[] = []): string {
  return optionIds.length ? `${menuItemId}:${[...optionIds].sort().join(",")}` : menuItemId;
}

/** The options a dish starts with in the picker: the first available option of each group that needs one. */
export function defaultOptions<G extends OptionGroupLike>(groups: G[]): string[] {
  const ids: string[] = [];
  for (const g of groups) {
    if (g.min < 1) continue;
    ids.push(...g.options.filter((o) => o.available).slice(0, g.min).map((o) => o.id));
  }
  return ids;
}

/**
 * Toggle an option in the picker. In a group of one (max 1) another option replaces the chosen one;
 * in other groups an option past the limit is not added.
 */
export function toggleOption<G extends OptionGroupLike>(groups: G[], ids: readonly string[], optionId: string): string[] {
  const group = groups.find((g) => g.options.some((o) => o.id === optionId));
  if (!group) return [...ids];
  if (ids.includes(optionId)) {
    // A group of exactly one keeps its choice: picking it again does not empty it.
    if (group.min === 1 && group.max === 1) return [...ids];
    return ids.filter((id) => id !== optionId);
  }
  const inGroup = new Set(group.options.map((o) => o.id));
  if (group.max === 1) return [...ids.filter((id) => !inGroup.has(id)), optionId];
  if (ids.filter((id) => inGroup.has(id)).length >= group.max) return [...ids];
  return [...ids, optionId];
}
