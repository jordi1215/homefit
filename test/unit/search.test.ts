import { describe, expect, it } from "vitest";
import { commuteMinutes, searchHomes } from "../../src/core/search.js";
import type { SearchInput, SearchOutput } from "../../src/core/schemas.js";
import { ANCHORS } from "../../src/data/places.js";
import { listing, sourceOf } from "../helpers/fixtures.js";

function run(input: Partial<SearchInput>, listings: ReturnType<typeof listing>[]): SearchOutput {
  const r = searchHomes({ mode: "rent", place: "Zilker", ...input }, sourceOf(listings));
  if (!r.ok) throw new Error(r.message);
  return r.output;
}
const ids = (o: SearchOutput) => o.homes.map((h) => h.id).sort();

describe("hard filters", () => {
  it("filters by mode and place", () => {
    const o = run({}, [listing("a"), listing("b", { mode: "buy" }), listing("c", { neighborhood: "Mueller", zip: "78723" })]);
    expect(ids(o)).toEqual(["a"]);
  });

  it("applies price, beds, baths, sqft and property type caps", () => {
    const base = [
      listing("ok"),
      listing("pricey", { price: 2600 }),
      listing("small", { beds: 1 }),
      listing("onebath", { baths: 1 }),
      listing("tiny", { sqft: 500 }),
      listing("house", { propertyType: "house" }),
    ];
    expect(ids(run({ max_price: 2500 }, base))).not.toContain("pricey");
    expect(ids(run({ beds_min: 2 }, base))).not.toContain("small");
    expect(ids(run({ baths_min: 1.5 }, base))).toEqual([]);
    expect(ids(run({ sqft_min: 800 }, base))).not.toContain("tiny");
    expect(ids(run({ property_types: ["house"] }, base))).toEqual(["house"]);
  });

  it("keeps homes with unknown square footage, marked not stated", () => {
    const o = run({ sqft_min: 800 }, [listing("nosqft", { sqft: undefined })]);
    expect(ids(o)).toEqual(["nosqft"]);
    expect(o.homes[0]!.watch_out).toContain("Square footage not stated");
  });

  it("excludes a must-have the listing denies, keeps one it doesn't mention", () => {
    const o = run({ must_have: ["garage"] }, [listing("has", { has: ["garage"] }), listing("lacks", { lacks: ["garage"] }), listing("unknown")]);
    expect(ids(o)).toEqual(["has", "unknown"]);
    const unknown = o.homes.find((h) => h.id === "unknown")!;
    expect(unknown.watch_out).toContain("Garage: not stated in the listing");
    expect(o.homes[0]!.id).toBe("has"); // confirmed ranks above not stated
  });

  it("maps pets to the rental's pet policy", () => {
    const o = run({ pets: ["dog"] }, [listing("dogs", { has: ["dog_ok"] }), listing("nodogs", { lacks: ["dog_ok"] })]);
    expect(ids(o)).toEqual(["dogs"]);
  });

  it("drops high-risk flood zones when asked", () => {
    const wet = listing("wet", { flood: { status: "ok", value: { zone: "AE", high_risk: true }, source: "fixture", asOf: "2026-12-09" } });
    expect(ids(run({}, [wet, listing("dry")]))).toEqual(["dry", "wet"]);
    expect(ids(run({ avoid_flood_zone: true }, [wet, listing("dry")]))).toEqual(["dry"]);
  });

  it("filters by estimated commute", () => {
    const ut = ANCHORS.find((a) => a.name === "UT Austin")!;
    const far = listing("far", { lat: 30.5085, lng: -97.6785 }); // Round Rock
    const near = listing("near");
    expect(commuteMinutes(far, ut)).toBeGreaterThan(30);
    expect(commuteMinutes(near, ut)).toBeLessThan(20);
    const o = run({ place: "Austin, TX", commute: [{ to: "UT Austin", max_minutes: 30 }] }, [far, near]);
    expect(ids(o)).toEqual(["near"]);
    expect(o.homes[0]!.commute_min).toHaveLength(1);
  });

  it("does not filter on a commute place it cannot find", () => {
    const o = run({ commute: [{ to: "my mom's house", max_minutes: 5 }] }, [listing("a")]);
    expect(ids(o)).toEqual(["a"]);
    expect(o.criteria.find((c) => c.field.startsWith("commute"))!.status).toBe("unverified");
  });

  it("skips excluded ids", () => {
    expect(ids(run({ exclude_ids: ["a"] }, [listing("a"), listing("b")]))).toEqual(["b"]);
  });
});

describe("soft wishes and ranking", () => {
  it("ranks nice-to-haves first without excluding anyone", () => {
    const o = run({ nice_to_have: ["pool"] }, [listing("plain", { price: 1500 }), listing("pool", { price: 1900, has: ["pool"] })]);
    expect(o.homes.map((h) => h.id)).toEqual(["pool", "plain"]);
    expect(o.homes[0]!.why_match).toContain("Pool (nice-to-have)");
  });

  it("sorts by price and by newest", () => {
    const list = [listing("a", { price: 2100, daysOnMarket: 1 }), listing("b", { price: 1900, daysOnMarket: 30 })];
    expect(run({ sort: "price" }, list).homes.map((h) => h.id)).toEqual(["b", "a"]);
    expect(run({ sort: "newest" }, list).homes.map((h) => h.id)).toEqual(["a", "b"]);
  });

  it("defaults to 6 results and caps at the limit", () => {
    const many = Array.from({ length: 12 }, (_, i) => listing(`h${i}`));
    expect(run({}, many).homes).toHaveLength(6);
    expect(run({ limit: 10 }, many).homes).toHaveLength(10);
    expect(run({}, many).total_matches).toBe(12);
  });
});

describe("freshness", () => {
  it("hides listings not seen in 14+ days and counts them", () => {
    const o = run({}, [listing("fresh"), listing("stale", { lastSeenDate: "2026-11-20" }), listing("edge", { lastSeenDate: "2026-11-25" })]);
    expect(ids(o)).toEqual(["edge", "fresh"]);
    expect(o.hidden_stale).toBe(1);
  });

  it("counts only stale homes that would have matched", () => {
    const o = run({ max_price: 1000 }, [listing("stale", { lastSeenDate: "2026-11-01" })]);
    expect(o.hidden_stale).toBe(0);
  });
});

describe("relaxation", () => {
  const list = [
    listing("a", { price: 2600, beds: 3 }),
    listing("b", { price: 2700, beds: 3 }),
    listing("c", { price: 2800, beds: 3 }),
    listing("d", { price: 1500, beds: 1 }),
  ];

  it("names the filter whose drop adds the most homes", () => {
    const o = run({ max_price: 2000, beds_min: 3 }, list);
    expect(o.total_matches).toBe(0);
    expect(o.relaxation).toEqual({ drop: "Rent up to $2,000/mo", field: "max_price", adds: 3, args: { mode: "rent", place: "Zilker", beds_min: 3 } });
  });

  it("is absent when 3 or more homes match", () => {
    expect(run({ beds_min: 3 }, list).relaxation).toBeUndefined();
  });

  it("is absent when even dropping two filters adds nothing", () => {
    expect(run({ max_price: 1000, beds_min: 5, property_types: ["house"] }, list).relaxation).toBeUndefined();
  });
});

describe("place", () => {
  it("returns an error naming the covered metros for an unknown place", () => {
    const r = searchHomes({ mode: "rent", place: "Baltimore County, MD" }, sourceOf([listing("a")]));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/Austin, TX and SF Peninsula, CA/);
  });

  it("is deterministic", () => {
    const list = Array.from({ length: 8 }, (_, i) => listing(`h${i}`, { price: 1800 + i * 10 }));
    expect(run({ nice_to_have: ["pool"] }, list)).toEqual(run({ nice_to_have: ["pool"] }, list));
  });
});
