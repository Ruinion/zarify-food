import { Currency } from "@prisma/client";
import { CURRENCIES } from "@zarify/shared";
import { describe, expect, it } from "vitest";

describe("currencies", () => {
  it("are the same in the database and in the apps", () => {
    expect(Object.values(Currency).sort()).toEqual(Object.keys(CURRENCIES).sort());
  });
});
