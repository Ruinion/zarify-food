import { describe, expect, it } from "vitest";
import { requiredVenueDocs, venueComplete, venueReviewState, venueDocsDue, venueSections, type VenueApplicationState } from "./venue";

const full: VenueApplicationState = {
  name: "Shirin",
  cuisine: { ru: "Узбекская" },
  address: { uz: "Toshkent ko'chasi, 12" },
  lat: 39.65,
  lng: 66.96,
  phone: "+998660000000",
  imageUrl: "https://x/files/a.jpg",
  halal: true,
  legal: { legalForm: "llc", legalName: "Shirin LLC", taxId: "301234567", bankName: "Bank", bankCode: "00873", bankAccount: "2020 8000 9001 2345 6001" },
  documents: requiredVenueDocs(true).map((kind) => ({ kind, status: "pending" as const, expiresAt: kind === "sanitary" || kind === "halal" ? "2030-01-01" : null })),
  menuItems: 4,
};

describe("venue applications", () => {
  it("need the halal certificate only from halal venues", () => {
    expect(requiredVenueDocs(true)).toContain("halal");
    expect(requiredVenueDocs(false)).not.toContain("halal");
    expect(requiredVenueDocs(false)).not.toContain("lease");
  });

  it("are complete with every section filled in", () => {
    expect(venueComplete(full)).toBe(true);
    const s = venueSections({ ...full, menuItems: 1, imageUrl: "", legal: { ...full.legal, taxId: "12", bankAccount: "TR330006100519786457841326" } });
    expect(s.menu).toEqual({ done: 1, of: 3 });
    expect(s.photos).toEqual({ done: 3, of: 4 });
    expect(s.legal).toEqual({ done: 4, of: 5 }); // the IBAN is fine, the tax number is not
    // A certificate without its expiry date does not count.
    expect(venueSections({ ...full, documents: full.documents.map((d) => ({ ...d, expiresAt: null })) }).docs.done).toBe(3);
  });

  it("can be approved once every item is approved and nothing has expired", () => {
    const ok = { ...full, documents: full.documents.map((d) => ({ ...d, status: "approved" as const })) };
    const review = { info: { status: "ok" as const }, legal: { status: "ok" as const }, menu: { status: "ok" as const } };
    expect(venueReviewState(ok, review).approvable).toBe(true);
    expect(venueReviewState(ok, { ...review, menu: undefined }).unchecked).toEqual(["menu"]);
    expect(venueReviewState(ok, review, new Date("2031-01-01")).approvable).toBe(false);
    const bad = { ...ok, documents: ok.documents.map((d) => (d.kind === "owner_id" ? { ...d, status: "rejected" as const } : d)) };
    expect(venueReviewState(bad, { ...review, legal: { status: "bad", reason: "x" } }).rejected).toEqual(["owner_id", "legal"]);
  });
});

describe("venue documents due", () => {
  it("lists approved documents expired or expiring within 30 days, unless a new copy waits for a check", () => {
    const now = new Date("2026-12-12T12:00:00Z");
    const day = (n: number) => new Date(now.getTime() + n * 86_400_000);
    const due = venueDocsDue(
      [
        { kind: "sanitary", status: "approved", expiresAt: day(10) },
        { kind: "halal", status: "approved", expiresAt: day(-1) },
        { kind: "registration", status: "approved", expiresAt: null },
        { kind: "owner_id", status: "approved", expiresAt: day(40) },
        { kind: "lease", status: "pending", expiresAt: day(1) },
      ],
      now,
    );
    expect(due).toEqual([
      { kind: "halal", expiresAt: day(-1).toISOString(), expired: true },
      { kind: "sanitary", expiresAt: day(10).toISOString(), expired: false },
    ]);
    expect(venueDocsDue([{ kind: "halal", status: "approved", expiresAt: day(-1), renewalStatus: "pending" }], now)).toEqual([]);
    expect(venueDocsDue([{ kind: "halal", status: "approved", expiresAt: day(-1), renewalStatus: "rejected" }], now)).toHaveLength(1);
  });
});
