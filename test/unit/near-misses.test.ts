/**
 * No search ends in a dead end: when 0-2 homes match, the result carries near
 * misses, a one- or two-filter relaxation, and a nearby area that really has
 * matches. Unknown arguments land in the receipt.
 */
import { describe, expect, it } from "vitest";
import { searchHomes, searchSummary } from "../../src/core/search.js";
import { searchOutputSchema, type SearchInput, type SearchOutput } from "../../src/core/schemas.js";
import { listing, sourceOf } from "../helpers/fixtures.js";

function demo(input: SearchInput): SearchOutput {
  const r = searchHomes(input);
  if (!r.ok) throw new Error(r.message);
  return r.output;
}
function run(input: Partial<SearchInput> & Record<string, unknown>, listings: ReturnType<typeof listing>[]): SearchOutput {
  const r = searchHomes({ mode: "rent", place: "Zilker", ...input } as SearchInput, sourceOf(listings));
  if (!r.ok) throw new Error(r.message);
  return r.output;
}
const misses = (o: SearchOutput) => o.near_misses.map((h) => [h.id, h.misses.map((m) => m.label)]);

describe("San Mateo: buy under $1.6M, 3+ beds, 25 min to Stanford", () => {
  const o = demo({ mode: "buy", place: "San Mateo", max_price: 1_600_000, beds_min: 3, commute: [{ to: "Stanford", max_minutes: 25 }] });

  it("finds no match, and says so", () => {
    expect(o.total_matches).toBe(0);
    expect(o.homes).toEqual([]);
    expect(searchSummary(o)).toMatch(/^0 matches in San Mateo, CA/);
  });

  it("returns the closest near misses, each naming what it misses with numbers", () => {
    expect(o.near_misses.length).toBeGreaterThanOrEqual(1);
    expect(o.near_misses.length).toBeLessThanOrEqual(3);
    expect(misses(o)).toEqual([
      ["sfp-buy-011", ["2 bd (you asked 3+)", "~28 min to Stanford (limit 25)"]],
      ["sfp-buy-010", ["1 bd (you asked 3+)", "~29 min to Stanford (limit 25)"]],
    ]);
    for (const h of o.near_misses) expect(h.misses.map((m) => m.field)).toEqual(["beds_min", "commute:Stanford"]);
  });

  it("never counts a near miss as a match, and gives it no chip claiming the missed criterion", () => {
    const nearIds = o.near_misses.map((h) => h.id);
    expect(o.homes.filter((h) => nearIds.includes(h.id))).toEqual([]);
    expect(o.total_matches).toBe(0);
    for (const h of o.near_misses) expect(h.matched.map((c) => c.field)).not.toContain("beds_min");
    const text = searchSummary(o);
    expect(text).toContain("Not matches, closest:\n- [sfp-buy-011] 4424 N Claremont St, San Mateo: $1,180,000, 2 bd/1.5 ba. Misses: 2 bd (you asked 3+); ~28 min to Stanford (limit 25).");
    expect(text).not.toMatch(/^1\. /m);
  });

  it("drops two filters when no single drop helps, and gives the re-run arguments", () => {
    expect(o.relaxation).toEqual({
      drop: "3+ beds",
      field: "beds_min",
      also: { drop: "25 min or less to Stanford University", field: "commute:Stanford" },
      adds: 2,
      args: { mode: "buy", place: "San Mateo", max_price: 1_600_000 },
    });
    expect(searchSummary(o)).toContain('Dropping any one filter adds no homes. Dropping "3+ beds" and "25 min or less to Stanford University" together would add 2.');
  });

  it("says each filter dropped alone adds nothing, and that the wider area adds a home", () => {
    expect(o.single_changes).toEqual({
      drops: [
        { drop: "Price up to $1,600,000", field: "max_price", adds: 0 },
        { drop: "3+ beds", field: "beds_min", adds: 0 },
        { drop: "25 min or less to Stanford University", field: "commute:Stanford", adds: 0 },
      ],
      wider_area_adds: 1,
    });
    expect(searchSummary(o)).toContain(
      'One change at a time: dropping "Price up to $1,600,000" adds 0; dropping "3+ beds" adds 0; dropping "25 min or less to Stanford University" adds 0; searching covered areas within 15 km too adds 1.',
    );
  });

  it("suggests San Carlos, the nearby area with a home that fits the whole ask", () => {
    expect(o.nearby).toEqual({
      place: "San Carlos",
      label: "San Carlos, CA",
      matches: 1,
      args: { mode: "buy", place: "San Carlos", max_price: 1_600_000, beds_min: 3, commute: [{ to: "Stanford", max_minutes: 25 }] },
    });
    expect(searchSummary(o)).toContain("San Carlos, CA has 1 that fits the same search.");
  });

  it("validates against the output schema", () => {
    expect(searchOutputSchema.safeParse(o).success).toBe(true);
  });
});

describe("Palo Alto: buy under $2M", () => {
  const o = demo({ mode: "buy", place: "Palo Alto", max_price: 2_000_000 });

  it("returns near misses priced over the cap, closest first", () => {
    expect(o.total_matches).toBe(0);
    expect(misses(o)).toEqual([
      ["sfp-buy-001", ["$2.69M, $690K over"]],
      ["sfp-buy-002", ["$3.85M, $1.85M over"]],
      ["sfp-buy-003", ["$3.95M, $1.95M over"]],
    ]);
  });

  it("keeps the single-drop line when it helps", () => {
    expect(o.relaxation).toMatchObject({ drop: "Price up to $2,000,000", field: "max_price", adds: 3 });
    expect(o.relaxation?.also).toBeUndefined();
  });

  it("suggests Menlo Park, which has homes that fit the same search", () => {
    expect(o.nearby).toEqual({ place: "Menlo Park", label: "Menlo Park, CA", matches: 2, args: { mode: "buy", place: "Menlo Park", max_price: 2_000_000 } });
    const there = demo(o.nearby!.args);
    expect(there.total_matches).toBe(2);
    expect(searchSummary(o)).toContain("Menlo Park, CA has 2 that fit the same search.");
  });
});

describe("two-filter relaxation", () => {
  const list = [listing("a", { price: 2600, beds: 3 }), listing("b", { price: 2700, beds: 4 }), listing("c", { price: 1500, beds: 1 })];

  it("reports the best pair when no single drop adds a home", () => {
    const o = run({ max_price: 2000, beds_min: 3, property_types: ["house"] }, list);
    expect(o.total_matches).toBe(0);
    // Dropping price alone, beds alone or type alone adds nothing; price + type adds a and b.
    expect(o.relaxation).toEqual({
      drop: "Rent up to $2,000/mo",
      field: "max_price",
      also: { drop: "House", field: "property_types" },
      adds: 2,
      args: { mode: "rent", place: "Zilker", beds_min: 3 },
    });
  });

  it("keeps the single drop when one drop helps", () => {
    const o = run({ max_price: 2000, beds_min: 3 }, list);
    expect(o.relaxation).toMatchObject({ field: "max_price", adds: 2 });
    expect(o.relaxation?.also).toBeUndefined();
  });

  it("removes only the dropped entry from a list field", () => {
    const o = run({ must_have: ["garage", "pool"] }, [listing("a", { lacks: ["garage", "pool"] })]);
    expect(o.relaxation).toMatchObject({ field: "must_have:garage", also: { field: "must_have:pool" }, adds: 1 });
    expect(o.relaxation?.args.must_have).toBeUndefined();
  });
});

describe("near misses", () => {
  it("are absent when 3 or more match", () => {
    const o = run({ max_price: 2000 }, [listing("a"), listing("b"), listing("c"), listing("d", { price: 2100 })]);
    expect(o.total_matches).toBe(3);
    expect(o.near_misses).toEqual([]);
  });

  it("show up beside 1-2 matches, fewest misses first, then the smallest shortfall", () => {
    const o = run({ max_price: 2000, beds_min: 2 }, [
      listing("match"),
      listing("both", { price: 2050, beds: 1 }),
      listing("far", { price: 2900 }),
      listing("near", { price: 2100 }),
      listing("studio", { beds: 0 }),
    ]);
    expect(o.homes.map((h) => h.id)).toEqual(["match"]);
    expect(o.total_matches).toBe(1);
    expect(misses(o)).toEqual([
      ["near", ["$2,100/mo, $100 over"]],
      ["studio", ["Studio (you asked 2+)"]],
      ["far", ["$2,900/mo, $900 over"]],
    ]);
  });

  it("skip homes failing three or more criteria and homes already shown", () => {
    const o = run({ max_price: 2000, beds_min: 2, baths_min: 2, exclude_ids: ["shown"] }, [
      listing("three", { price: 2500, beds: 1, baths: 1 }),
      listing("shown", { baths: 1 }),
    ]);
    expect(o.near_misses).toEqual([]);
  });

  it("name the year built and the days on market with their numbers, and offer the drop", () => {
    const o = run({ year_built_min: 2000, days_on_market_min: 60 }, [
      listing("old", { yearBuilt: 1986, daysOnMarket: 80 }),
      listing("recent", { yearBuilt: 2015, daysOnMarket: 12 }),
    ]);
    expect(o.total_matches).toBe(0);
    expect(misses(o)).toEqual([
      ["old", ["Built 1986 (you asked 2000 or later)"]],
      ["recent", ["Listed 12 days (you asked 60+)"]],
    ]);
    // Either drop alone adds the home that fails only the other one.
    expect(o.single_changes?.drops).toEqual([
      { drop: "Built 2000 or later", field: "year_built_min", adds: 1 },
      { drop: "Listed 60+ days", field: "days_on_market_min", adds: 1 },
    ]);
    expect(o.relaxation).toMatchObject({ drop: "Built 2000 or later", field: "year_built_min", adds: 1, args: { days_on_market_min: 60 } });
    expect(o.relaxation?.args.year_built_min).toBeUndefined();
  });

  it("name a confirmed missing must-have and a high flood zone", () => {
    const wet = { status: "ok" as const, value: { zone: "AE", high_risk: true }, source: "fixture", asOf: "2026-12-09" };
    const o = run({ must_have: ["garage"], avoid_flood_zone: true }, [listing("nogarage", { lacks: ["garage"] }), listing("wet", { has: ["garage"], flood: wet })]);
    expect(misses(o).sort()).toEqual([
      ["nogarage", ["Listing says no garage"]],
      ["wet", ["Flood zone AE, high risk"]],
    ]);
  });
});

describe("nearby area", () => {
  const travis = (id: string, over: Parameters<typeof listing>[1] = {}) =>
    listing(id, { neighborhood: "Travis Heights", lat: 30.2475, lng: -97.7435, address: `${id} Kenwood Ave`, ...over });

  it("appears only when the nearby area really has matches for the same ask", () => {
    const zilker = listing("z", { price: 3000 });
    expect(run({ max_price: 2500 }, [zilker, travis("t", { price: 3100 })]).nearby).toBeUndefined();
    const o = run({ max_price: 2500 }, [zilker, travis("t", { price: 2400 })]);
    expect(o.nearby).toEqual({ place: "Travis Heights", label: "Travis Heights, Austin", matches: 1, args: { mode: "rent", place: "Travis Heights", max_price: 2500 } });
  });

  it("does not count stale listings there", () => {
    expect(run({ max_price: 2500 }, [travis("t", { lastSeenDate: "2026-10-01" })]).nearby).toBeUndefined();
  });

  it("needs more matches there than here", () => {
    expect(run({}, [listing("z"), travis("t")]).nearby).toBeUndefined();
  });

  it("is not an area the search already covers", () => {
    // ZIP 78704 holds both Zilker and Travis Heights.
    const r = searchHomes({ mode: "rent", place: "78704", max_price: 1000 }, sourceOf([listing("z"), travis("t")]));
    expect(r.ok && r.output.nearby).toBeUndefined();
  });
});

describe("unknown arguments", () => {
  it("land in the receipt as unsupported instead of being dropped silently", () => {
    const o = run({ beds_min: 2, criteria: { beds_min: 3 }, yard: true }, [listing("a")]);
    const unknown = o.criteria.filter((c) => c.field.startsWith("unknown:"));
    expect(unknown).toEqual([
      {
        field: "unknown:criteria",
        ask: "criteria",
        kind: "unsupported",
        status: "unsupported",
        note: '"criteria" is not a search_homes field, so it was not applied. Put criteria at the top level of the call, not nested.',
      },
      {
        field: "unknown:yard",
        ask: "yard",
        kind: "unsupported",
        status: "unsupported",
        note: '"yard" is not a search_homes field, so it was not applied. For "Fenced yard", use must_have or nice_to_have: ["fenced_yard"].',
      },
    ]);
    expect(searchSummary(o)).toContain("Ignored, not search_homes fields: criteria; yard.");
    // The known criteria still apply, and the echo carries no unknown key.
    expect(o.criteria.find((c) => c.field === "beds_min")?.status).toBe("applied");
    expect(Object.keys(o.echo)).toEqual(["mode", "place", "beds_min"]);
  });
});
