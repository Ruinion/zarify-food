import { describe, expect, it } from "vitest";
import { cartLineKey, checkOptions, defaultOptions, toggleOption, validOptionGroup } from "./options";

const size = { id: "size", min: 1, max: 1, options: [{ id: "s", price: 0, available: true }, { id: "l", price: 900, available: true }] };
const extras = {
  id: "extras",
  min: 0,
  max: 2,
  options: [{ id: "cheese", price: 300, available: true }, { id: "egg", price: 200, available: true }, { id: "bacon", price: 500, available: false }],
};
const groups = [size, extras];

describe("menu add-ons", () => {
  it("price the chosen options, in the menu's order", () => {
    const r = checkOptions(groups, ["egg", "l", "cheese"]);
    expect(r.ok && r.price).toBe(1400);
    expect(r.ok && r.chosen.map((c) => c.option.id)).toEqual(["l", "cheese", "egg"]);
    expect(checkOptions([], [])).toEqual({ ok: true, chosen: [], price: 0 });
  });

  it("refuse a missing choice, too many, unknown or stopped options", () => {
    expect(checkOptions(groups, [])).toMatchObject({ ok: false, code: "options_required", groupId: "size" });
    expect(checkOptions(groups, ["s", "l"])).toMatchObject({ ok: false, code: "options_invalid", groupId: "size" });
    expect(checkOptions(groups, ["s", "cheese", "egg", "cheese"])).toMatchObject({ ok: false, code: "options_invalid" });
    expect(checkOptions(groups, ["s", "nope"])).toMatchObject({ ok: false, code: "options_invalid", optionId: "nope" });
    expect(checkOptions(groups, ["s", "bacon"])).toMatchObject({ ok: false, code: "option_unavailable", optionId: "bacon" });
  });

  it("check a group's limits", () => {
    expect(validOptionGroup(size)).toBe(true);
    expect(validOptionGroup({ min: 2, max: 1, options: [1, 2] })).toBe(false);
    expect(validOptionGroup({ min: 0, max: 3, options: [1, 2] })).toBe(false);
    expect(validOptionGroup({ min: 0, max: 0, options: [1] })).toBe(false);
    expect(validOptionGroup({ min: 0, max: 1, options: [] })).toBe(false);
  });

  it("start the picker on the first option of required groups and toggle within limits", () => {
    expect(defaultOptions(groups)).toEqual(["s"]);
    expect(toggleOption(groups, ["s"], "l")).toEqual(["l"]);
    expect(toggleOption(groups, ["l"], "l")).toEqual(["l"]);
    const two = toggleOption(groups, toggleOption(groups, ["s"], "cheese"), "egg");
    expect(two).toEqual(["s", "cheese", "egg"]);
    expect(toggleOption(groups, two, "bacon")).toEqual(two);
    expect(toggleOption(groups, two, "cheese")).toEqual(["s", "egg"]);
  });

  it("key cart lines by the dish and its options", () => {
    expect(cartLineKey("m1")).toBe("m1");
    expect(cartLineKey("m1", ["b", "a"])).toBe(cartLineKey("m1", ["a", "b"]));
    expect(cartLineKey("m1", ["a"])).not.toBe(cartLineKey("m1"));
  });
});
