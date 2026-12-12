import { describe, expect, it } from "vitest";
import { searchHomes } from "../../src/core/search.js";
import type { SearchInput } from "../../src/core/schemas.js";
import { listing, sourceOf } from "../helpers/fixtures.js";

const src = sourceOf([
  listing("a", { has: ["garage", "dog_ok"], lacks: ["in_unit_laundry", "pool", "cat_ok"] }),
  listing("b", { mode: "buy", price: 600_000, has: ["no_hoa"] }),
]);

function criteria(input: SearchInput) {
  const r = searchHomes(input, src);
  if (!r.ok) throw new Error(r.message);
  return r.output.criteria;
}

describe("receipt", () => {
  const full: SearchInput = {
    mode: "rent",
    place: "Zilker",
    max_price: 2500,
    max_monthly_cost: 2600,
    beds_min: 2,
    baths_min: 1,
    sqft_min: 700,
    year_built_min: 2000,
    days_on_market_min: 60,
    property_types: ["apartment", "condo"],
    must_have: ["garage", "in_unit_laundry"],
    nice_to_have: ["pool"],
    pets: ["dog", "cat"],
    commute: [{ to: "UT Austin", max_minutes: 30 }, { to: "Grandma's place", max_minutes: 20 }],
    avoid_flood_zone: true,
    other_requests: ["safe neighborhood", "lots of natural light"],
    exclude_ids: ["zzz"],
    sort: "fit",
    limit: 6,
  };

  it("gives every criterion field exactly one line with the right status", () => {
    const got = Object.fromEntries(criteria(full).map((c) => [c.field, `${c.kind}/${c.status}`]));
    expect(got).toEqual({
      mode: "hard/applied",
      place: "hard/applied",
      max_price: "hard/applied",
      max_monthly_cost: "hard/applied",
      beds_min: "hard/applied",
      baths_min: "hard/applied",
      sqft_min: "hard/applied",
      year_built_min: "hard/applied",
      days_on_market_min: "hard/applied",
      property_types: "hard/applied",
      "must_have:garage": "hard/applied",
      "must_have:in_unit_laundry": "hard/applied",
      "nice_to_have:pool": "soft/applied",
      "pets:dog": "hard/applied",
      "pets:cat": "hard/applied",
      "commute:UT Austin": "hard/approximated",
      "commute:Grandma's place": "hard/unverified",
      avoid_flood_zone: "hard/applied",
      "other_requests:safe neighborhood": "declined/declined",
      "other_requests:lots of natural light": "unsupported/unsupported",
      exclude_ids: "hard/applied",
    });
    // No field appears twice.
    const fields = criteria(full).map((c) => c.field);
    expect(new Set(fields).size).toBe(fields.length);
  });

  it("says on the receipt how year built and days on market were read", () => {
    const c = criteria({ mode: "rent", place: "Zilker", year_built_min: 2000, days_on_market_min: 60 });
    const year = c.find((x) => x.field === "year_built_min")!;
    expect(year.ask).toBe("Built 2000 or later");
    expect(year.note).toBe("Homes that don't list a year built stay in, marked not stated.");
    const days = c.find((x) => x.field === "days_on_market_min")!;
    expect(days.ask).toBe("Listed 60+ days");
    // A long-sitting listing is not a stale one: the stale cut still applies on top.
    expect(days.note).toBe("Days on the market, not freshness: a listing not seen in 14+ days is still hidden as stale.");
  });

  it("marks the buy monthly-cost cap as approximated and pets as unverified", () => {
    const c = criteria({ mode: "buy", place: "Zilker", max_monthly_cost: 5000, pets: ["dog"], must_have: ["no_hoa"] });
    expect(c.find((x) => x.field === "max_monthly_cost")!.status).toBe("approximated");
    expect(c.find((x) => x.field === "pets:dog")!.status).toBe("unverified");
    expect(c.find((x) => x.field === "must_have:no_hoa")!.status).toBe("applied");
  });

  it("marks a feature none of the listings state as not checked, and keeps every home", () => {
    // RentCast states no pets, laundry or pool, so on its data these asks can't filter or rank.
    const silent = sourceOf([listing("a"), listing("b", { price: 1800 })]);
    const r = searchHomes({ mode: "rent", place: "Zilker", must_have: ["in_unit_laundry"], nice_to_have: ["pool"], pets: ["dog"], must_have_strict: true }, silent);
    if (!r.ok) throw new Error(r.message);
    const by = (f: string) => r.output.criteria.find((x) => x.field === f)!;
    expect(by("must_have:in_unit_laundry").status).toBe("unverified");
    expect(by("must_have:in_unit_laundry").note).toBe("None of these listings say, so this was not checked. Each home shows it as not stated, to ask about.");
    expect(by("pets:dog").status).toBe("unverified");
    expect(by("nice_to_have:pool").status).toBe("unverified");
    expect(by("must_have_strict").status).toBe("unverified");
    expect(r.output.total_matches).toBe(2);
  });

  it("does not check HOA on rentals", () => {
    const c = criteria({ mode: "rent", place: "Zilker", must_have: ["no_hoa"] });
    expect(c.find((x) => x.field === "must_have:no_hoa")!.status).toBe("unverified");
  });

  it("carries the fixed decline copy and still runs the search", () => {
    const r = searchHomes({ mode: "rent", place: "Zilker", other_requests: ["people like us"] }, src);
    expect(r.ok && r.output.homes.length).toBe(1);
    const declined = r.ok ? r.output.criteria.find((c) => c.status === "declined") : undefined;
    expect(declined?.note).toMatch(/^I don't filter on who lives nearby\./);
  });

  it("echoes the input so the model can refine it", () => {
    const r = searchHomes(full, src);
    expect(r.ok && r.output.echo).toEqual(full);
  });
});
