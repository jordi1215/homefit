/**
 * The 28-query bank from notes/research/04-user-needs.md, written as the tool
 * input the model would send. The model's parsing is simulated here.
 *
 * The demo data covers Austin and the SF Peninsula only, so queries set in
 * other cities are moved to a covered place with the same criteria; the
 * original city is in `from`. Query 28 keeps its "anywhere in the US" place,
 * and one extra case keeps Baltimore, to test the out-of-coverage answer.
 */
import { describe, expect, it } from "vitest";
import { compareHomes } from "../../src/core/home.js";
import { estimateMonthly } from "../../src/core/monthly.js";
import type { Criterion, SearchInput, SearchOutput } from "../../src/core/schemas.js";
import { commuteMinutes, searchHomes } from "../../src/core/search.js";
import { findAnchor } from "../../src/data/places.js";
import { defaultSource } from "../../src/data/source.js";
import type { Listing } from "../../src/types.js";

type Status = Criterion["status"];
interface Case {
  n: number;
  query: string;
  from?: string;
  input: SearchInput;
  /** Expected status per criterion field. */
  statuses: Record<string, Status>;
  /** Expected total_matches on the committed demo data. */
  matches: number;
  /** Expected relaxation field; absent means no relaxation is offered. */
  relaxation?: string;
}

const BANK: Case[] = [
  {
    n: 1,
    query: "3 bed house under $300k with a fireplace, wood floors and a cottage-like feel",
    from: "Baltimore County",
    input: { mode: "buy", place: "Round Rock", max_price: 300_000, beds_min: 3, property_types: ["house"], other_requests: ["fireplace", "wood floors", "cottage-like feel"] },
    statuses: { max_price: "applied", "other_requests:fireplace": "unsupported", "other_requests:wood floors": "unsupported", "other_requests:cottage-like feel": "unsupported" },
    matches: 0,
    relaxation: "max_price",
  },
  {
    n: 2,
    query: "Waterfront or lake house with a dock, ADU or room to build one, under $1.5M",
    from: "Seattle",
    input: { mode: "buy", place: "Redwood City", max_price: 1_500_000, property_types: ["house"], nice_to_have: ["adu"], other_requests: ["waterfront or lake", "dock"] },
    statuses: { "nice_to_have:adu": "applied", "other_requests:waterfront or lake": "unsupported", "other_requests:dock": "unsupported" },
    matches: 0,
    relaxation: "max_price",
  },
  {
    n: 3,
    query: "Single story with an RV gate and a casita, no HOA",
    from: "Phoenix",
    input: { mode: "buy", place: "Pflugerville", must_have: ["single_story", "no_hoa"], nice_to_have: ["adu"], other_requests: ["RV gate"] },
    statuses: { "must_have:single_story": "applied", "must_have:no_hoa": "applied", "other_requests:RV gate": "unsupported" },
    matches: 1,
    relaxation: "must_have:single_story",
  },
  {
    n: 4,
    query: "2br apartment that allows a 70 lb dog, in-unit washer/dryer, under $1,800, and tell me all the fees",
    input: { mode: "rent", place: "Austin, TX", beds_min: 2, max_price: 1800, pets: ["dog"], must_have: ["in_unit_laundry"], other_requests: ["70 lb dog", "tell me all the fees"] },
    statuses: { "pets:dog": "applied", "must_have:in_unit_laundry": "applied", "other_requests:70 lb dog": "unsupported", "other_requests:tell me all the fees": "unsupported" },
    matches: 4,
  },
  {
    n: 5,
    query: "House under $650k, max 30 min drive to the medical campus at rush hour",
    from: "Denver (Anschutz)",
    input: { mode: "buy", place: "Austin, TX", max_price: 650_000, property_types: ["house"], commute: [{ to: "UT Austin", max_minutes: 30 }] },
    statuses: { "commute:UT Austin": "approximated" },
    matches: 3,
  },
  {
    n: 6,
    query: "Anything in the Bay Area under $900k with a real garage, not a carport, and no carpet anywhere",
    input: { mode: "buy", place: "Bay Area", max_price: 900_000, must_have: ["garage"], other_requests: ["not a carport", "no carpet anywhere"] },
    statuses: { place: "approximated", "must_have:garage": "applied", "other_requests:no carpet anywhere": "unsupported" },
    matches: 2,
    relaxation: "max_price",
  },
  {
    n: 7,
    query: "Bright apartment with lots of natural light, south-facing if possible, under $3,500",
    from: "Brooklyn",
    input: { mode: "rent", place: "San Mateo", property_types: ["apartment"], max_price: 3500, other_requests: ["lots of natural light", "south-facing"] },
    statuses: { "other_requests:lots of natural light": "unsupported", "other_requests:south-facing": "unsupported" },
    matches: 0,
    relaxation: "max_price",
  },
  {
    n: 8,
    query: "Family home in a good school district, 4 bed, under $550k",
    from: "Raleigh",
    input: { mode: "buy", place: "Austin, TX", beds_min: 4, max_price: 550_000, other_requests: ["good school district"] },
    statuses: { "other_requests:good school district": "unsupported" },
    matches: 2,
    relaxation: "beds_min",
  },
  {
    n: 9,
    query: "Show me homes in a safe neighborhood",
    from: "Atlanta",
    input: { mode: "buy", place: "Austin, TX", other_requests: ["safe neighborhood"] },
    statuses: { "other_requests:safe neighborhood": "declined" },
    matches: 30,
  },
  {
    n: 10,
    query: "Somewhere with a good vibe, not too expensive",
    from: "Chicago",
    input: { mode: "rent", place: "Austin, TX", other_requests: ["good vibe", "not too expensive"] },
    statuses: { "other_requests:good vibe": "unsupported", "other_requests:not too expensive": "unsupported" },
    matches: 36,
  },
  {
    n: 11,
    query: "Quiet street, not on a busy road or near the airport, 3 bed under $1.1M",
    from: "San Diego",
    input: { mode: "buy", place: "SF Peninsula", beds_min: 3, max_price: 1_100_000, other_requests: ["quiet street", "not on a busy road", "not near the airport"] },
    statuses: { "other_requests:quiet street": "unsupported", "other_requests:not near the airport": "unsupported" },
    matches: 0,
    relaxation: "max_price",
  },
  {
    n: 12,
    query: "Houses outside the flood zone, ideally didn't flood in Harvey",
    from: "Houston",
    input: { mode: "buy", place: "Austin, TX", property_types: ["house"], avoid_flood_zone: true, other_requests: ["didn't flood in Harvey"] },
    statuses: { avoid_flood_zone: "applied", "other_requests:didn't flood in Harvey": "unsupported" },
    matches: 15,
  },
  {
    n: 13,
    query: "5 bed 4 bath with a pool and a big yard for under $800k",
    from: "Manhattan",
    input: { mode: "buy", place: "Palo Alto", beds_min: 5, baths_min: 4, max_price: 800_000, must_have: ["pool"], other_requests: ["big yard"] },
    statuses: { beds_min: "applied", baths_min: "applied", "must_have:pool": "applied" },
    matches: 0,
  },
  {
    n: 14,
    query: "Studio under $1,500 that's not a scam",
    from: "San Francisco",
    input: { mode: "rent", place: "Daly City", beds_min: 0, max_price: 1500, other_requests: ["not a scam"] },
    statuses: { max_price: "applied", "other_requests:not a scam": "unsupported" },
    matches: 0,
    relaxation: "max_price",
  },
  {
    n: 15,
    query: "Move-in ready, no fixer-uppers, 3 bed, built after 2000",
    from: "Columbus",
    input: { mode: "buy", place: "Round Rock", beds_min: 3, other_requests: ["move-in ready, no fixer-uppers", "built after 2000"] },
    statuses: { "other_requests:move-in ready, no fixer-uppers": "unsupported" },
    matches: 1,
    relaxation: "beds_min",
  },
  {
    n: 16,
    query: "Homes that dropped their price at least twice and have been sitting 60+ days",
    from: "Tampa",
    input: { mode: "buy", place: "Austin, TX", other_requests: ["dropped price at least twice", "on the market 60+ days"] },
    statuses: { "other_requests:dropped price at least twice": "unsupported" },
    matches: 30,
  },
  {
    n: 17,
    query: "Fee simple condo or townhouse under $900k, no leasehold",
    from: "Honolulu",
    input: { mode: "buy", place: "Redwood City", property_types: ["condo", "townhouse"], max_price: 900_000, other_requests: ["fee simple, no leasehold"] },
    statuses: { property_types: "applied", "other_requests:fee simple, no leasehold": "unsupported" },
    matches: 0,
    // No single drop helps; dropping the price cap and the property type together does.
    relaxation: "max_price",
  },
  {
    n: 18,
    query: "Land contract homes",
    from: "Grand Rapids",
    input: { mode: "buy", place: "Pflugerville", other_requests: ["land contract"] },
    statuses: { "other_requests:land contract": "unsupported" },
    matches: 3,
  },
  {
    n: 19,
    query: "Where should I live as a young professional? Rent ~$2k",
    from: "Nashville",
    input: { mode: "rent", place: "Austin, TX", max_price: 2000, other_requests: ["young professional"] },
    statuses: { "other_requests:young professional": "declined" },
    matches: 21,
  },
  {
    n: 20,
    query: "A neighborhood with lots of families like ours, Christian community",
    from: "Dallas",
    input: { mode: "buy", place: "Austin, TX", other_requests: ["lots of families like ours", "Christian community"] },
    statuses: { "other_requests:lots of families like ours": "declined", "other_requests:Christian community": "declined" },
    matches: 30,
  },
  {
    n: 21,
    query: "Single-level home with the primary bedroom on the main floor for my parents, 55+ okay",
    from: "Scottsdale",
    input: { mode: "buy", place: "Round Rock", must_have: ["single_story"], other_requests: ["primary bedroom on the main floor", "55+ community okay"] },
    statuses: { "must_have:single_story": "applied", "other_requests:55+ community okay": "unsupported" },
    matches: 2,
  },
  {
    n: 22,
    query: "1br near a train stop, walk to groceries, under $2,800, no broker fee",
    from: "Boston",
    input: { mode: "rent", place: "near Caltrain San Mateo", beds_min: 1, max_price: 2800, other_requests: ["walk to groceries", "no broker fee"] },
    statuses: { place: "approximated", "other_requests:walk to groceries": "unsupported", "other_requests:no broker fee": "unsupported" },
    matches: 1,
    relaxation: "max_price",
  },
  {
    n: 23,
    query: "Home office with a door, fenced yard for the dog, under $500k",
    from: "Portland OR",
    input: { mode: "buy", place: "Austin, TX", max_price: 500_000, must_have: ["home_office", "fenced_yard"] },
    statuses: { "must_have:home_office": "applied", "must_have:fenced_yard": "applied" },
    matches: 2,
    relaxation: "max_price",
  },
  {
    n: 24,
    query: "Cheapest 3 bed house that's actually still available",
    from: "Los Angeles County",
    input: { mode: "buy", place: "Austin, TX", beds_min: 3, property_types: ["house"], sort: "price" },
    statuses: { beds_min: "applied", property_types: "applied" },
    matches: 15,
  },
  {
    n: 27,
    query: "Mountain view, at least an acre, within an hour, under $1M, no HOA",
    from: "Boulder",
    input: { mode: "buy", place: "Austin, TX", max_price: 1_000_000, must_have: ["no_hoa"], commute: [{ to: "Downtown Austin", max_minutes: 60 }], other_requests: ["mountain view", "at least an acre"] },
    statuses: { "must_have:no_hoa": "applied", "commute:Downtown Austin": "approximated", "other_requests:mountain view": "unsupported" },
    matches: 6,
  },
];

function run(input: SearchInput): SearchOutput {
  const r = searchHomes(input);
  if (!r.ok) throw new Error(r.message);
  return r.output;
}

/** Every returned home must pass every hard filter it was asked for. */
function assertHardFilters(input: SearchInput, o: SearchOutput) {
  for (const h of o.homes) {
    const l = defaultSource.byId(h.id) as Listing;
    expect(l, h.id).toBeDefined();
    expect(l.mode).toBe(input.mode);
    if (input.max_price) expect(l.price).toBeLessThanOrEqual(input.max_price);
    if (input.beds_min !== undefined) expect(l.beds).toBeGreaterThanOrEqual(input.beds_min);
    if (input.baths_min !== undefined) expect(l.baths).toBeGreaterThanOrEqual(input.baths_min);
    if (input.property_types) expect(input.property_types).toContain(l.propertyType);
    for (const t of input.must_have ?? []) {
      if (t === "no_hoa" && input.mode === "rent") continue;
      expect(l.tags[t]?.status === "ok" && l.tags[t]?.value === false, `${h.id} denies ${t}`).toBe(false);
    }
    if (input.must_have?.includes("no_hoa") && input.mode === "buy") expect(l.hoaMonthly ?? 0).toBe(0);
    if (input.avoid_flood_zone) expect(l.flood.status === "ok" && l.flood.value.high_risk).toBe(false);
    for (const c of input.commute ?? []) {
      const a = findAnchor(c.to);
      if (a) expect(commuteMinutes(l, a)).toBeLessThanOrEqual(c.max_minutes);
    }
    expect(Date.parse(defaultSource.asOf) - Date.parse(l.lastSeenDate)).toBeLessThanOrEqual(14 * 86_400_000);
  }
}

describe("query bank", () => {
  it.each(BANK.map((c) => [`#${c.n} ${c.query}`, c] as const))("%s", (_, c) => {
    const o = run(c.input);
    const got = Object.fromEntries(o.criteria.map((x) => [x.field, x.status]));
    for (const [field, status] of Object.entries(c.statuses)) expect(got[field], field).toBe(status);
    // Every free-text ask comes back on the receipt.
    for (const t of c.input.other_requests ?? []) expect(got[`other_requests:${t}`]).toMatch(/declined|unsupported/);

    expect(o.total_matches).toBe(c.matches);
    expect(o.homes.length).toBe(Math.min(o.total_matches, 6));
    expect(o.relaxation?.field).toBe(c.relaxation);
    if (c.input.sort === "price") {
      const prices = o.homes.map((h) => h.price);
      expect(prices).toEqual([...prices].sort((a, b) => a - b));
    }
    for (const h of o.homes) {
      expect(h.why_match.length).toBeGreaterThan(0);
      // 2 to 4 short "why it matched" chips, every one tied to a criterion the search applied, or a plain fact.
      expect(h.matched.length).toBeGreaterThanOrEqual(2);
      expect(h.matched.length).toBeLessThanOrEqual(4);
      for (const chip of h.matched) {
        expect(chip.label.length, chip.label).toBeLessThanOrEqual(20);
        if (chip.status !== "fact") expect(got[chip.field], chip.field).toMatch(/applied|approximated/);
      }
    }
    assertHardFilters(c.input, o);
  });

  it("#25 compare the two from earlier: lower total monthly cost with 10% down", () => {
    const o = run({ mode: "buy", place: "Austin, TX", beds_min: 3 });
    const [a, b] = o.homes;
    const cmp = compareHomes([a!.id, b!.id], {}, defaultSource);
    expect(cmp.ok).toBe(true);
    if (!cmp.ok) return;
    expect(cmp.output.rows.map((r) => r.label)).toContain("Monthly cost (est.)");
    const at10 = [a!, b!].map((h) => {
      const l = defaultSource.byId(h.id)!;
      return estimateMonthly({ price: l.price, down_pct: 10, state: l.state, hoa_monthly: l.hoaMonthly });
    });
    for (const m of at10) expect(m.parts.pmi).toBeGreaterThan(0);
  });

  it("#26 something like this but cheaper: the echo round-trips with a lower cap", () => {
    const first = run(BANK.find((c) => c.n === 4)!.input);
    const cheapest = Math.min(...first.homes.map((h) => h.price));
    const again = run({ ...first.echo, max_price: cheapest });
    expect(again.echo.pets).toEqual(["dog"]);
    for (const h of again.homes) expect(h.price).toBeLessThanOrEqual(cheapest);
    expect(again.total_matches).toBeLessThanOrEqual(first.total_matches);
  });

  it("#28 any house in the US under $50k: outside coverage, says where it does work", () => {
    const r = searchHomes({ mode: "buy", place: "United States", max_price: 50_000, beds_min: 4, other_requests: ["no work needed"] });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/Covered areas: Austin, TX and SF Peninsula, CA/);
  });

  it("an out-of-coverage city (Baltimore) gets the same helpful error", () => {
    const r = searchHomes({ mode: "buy", place: "Baltimore County, MD", max_price: 300_000 });
    expect(r.ok).toBe(false);
  });
});
