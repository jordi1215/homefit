import { describe, expect, it } from "vitest";
import type { SearchInput } from "../../src/core/schemas.js";
import { searchHomes } from "../../src/core/search.js";
import { listing, sourceOf } from "../helpers/fixtures.js";

function chips(input: SearchInput, src = sourceOf([listing("a")])) {
  const r = searchHomes(input, src);
  if (!r.ok) throw new Error(r.message);
  return r.output.homes.map((h) => h.matched.map((c) => `${c.label} [${c.status}]`));
}

describe("why-matched chips", () => {
  it("puts price vs cap, beds and must-haves first, with not-stated tags ahead of met ones", () => {
    const src = sourceOf([listing("a", { price: 2950, beds: 3, has: ["in_unit_laundry"] })]);
    const got = chips({ mode: "rent", place: "Zilker", max_price: 3000, beds_min: 3, must_have: ["in_unit_laundry", "fenced_yard"], nice_to_have: ["pool"] }, src);
    expect(got).toEqual([["$2,950 ≤ $3,000 [met]", "3 bd [met]", "yard: not stated [not_stated]", "In-unit laundry [met]"]]);
  });

  it("names the criterion field each chip reports on", () => {
    const r = searchHomes({ mode: "rent", place: "Zilker", max_price: 3000, pets: ["dog"], commute: [{ to: "UT Austin", max_minutes: 40 }] }, sourceOf([listing("a")]));
    if (!r.ok) throw new Error(r.message);
    expect(r.output.homes[0]!.matched.map((c) => c.field)).toEqual(["max_price", "pets:dog", "commute:UT Austin"]);
  });

  it("shortens sale prices and long commute anchors to stay under 20 characters", () => {
    const src = sourceOf([listing("a", { mode: "buy", price: 1_250_000, state: "TX" })]);
    const got = chips({ mode: "buy", place: "Zilker", max_price: 1_300_000, commute: [{ to: "Tesla", max_minutes: 60 }, { to: "Downtown Austin", max_minutes: 30 }] }, src);
    expect(got[0]![0]).toBe("$1.25M ≤ $1.3M [met]");
    expect(got[0]![1]).toMatch(/^~\d+ min to Tesla \[met\]$/);
    expect(got[0]![2]).toMatch(/^~\d+ min to Downtown \[met\]$/);
  });

  it("marks a missing square footage as not stated", () => {
    const src = sourceOf([listing("a", { sqft: undefined })]);
    expect(chips({ mode: "rent", place: "Zilker", sqft_min: 800, beds_min: 1 }, src)).toEqual([["2 bd [met]", "sq ft: not stated [not_stated]"]]);
  });

  it("pads a card with plain facts when the search has fewer than 2 chip criteria", () => {
    expect(chips({ mode: "rent", place: "Zilker" })).toEqual([["2 bd [fact]", "1 ba [fact]"]]);
    expect(chips({ mode: "rent", place: "Zilker", beds_min: 2 })).toEqual([["2 bd [met]", "1 ba [fact]"]]);
  });

  it("keeps at most 4 chips", () => {
    const got = chips({ mode: "rent", place: "Zilker", max_price: 3000, beds_min: 1, baths_min: 1, must_have: ["garage", "pool", "adu"] });
    expect(got[0]).toHaveLength(4);
  });
});
