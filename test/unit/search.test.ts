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

  it("applies year built and days on market, and says so on the card", () => {
    const base = [
      listing("new", { yearBuilt: 2015, daysOnMarket: 80 }),
      listing("old", { yearBuilt: 1962, daysOnMarket: 80 }),
      listing("fresh", { yearBuilt: 2015, daysOnMarket: 3 }),
    ];
    expect(ids(run({ year_built_min: 2000 }, base))).toEqual(["fresh", "new"]);
    expect(ids(run({ days_on_market_min: 60 }, base))).toEqual(["new", "old"]);
    expect(ids(run({ year_built_min: 2000, days_on_market_min: 60 }, base))).toEqual(["new"]);

    const o = run({ year_built_min: 2000, days_on_market_min: 60 }, base);
    expect(o.homes[0]!.matched).toEqual([
      { field: "year_built_min", label: "Built 2015", status: "met" },
      { field: "days_on_market_min", label: "Listed 80 days", status: "met" },
    ]);
  });

  it("keeps homes with unknown year built, marked not stated", () => {
    const o = run({ year_built_min: 2000 }, [listing("noyear", { yearBuilt: undefined }), listing("old", { yearBuilt: 1962 })]);
    expect(ids(o)).toEqual(["noyear"]);
    expect(o.homes[0]!.watch_out).toContain("Year built not stated");
    expect(o.homes[0]!.matched).toContainEqual({ field: "year_built_min", label: "built: not stated", status: "not_stated" });
  });

  it("keeps a stale listing hidden however long it has been on the market", () => {
    const stale = listing("stale", { daysOnMarket: 90, lastSeenDate: "2026-11-01" });
    const o = run({ days_on_market_min: 60 }, [stale, listing("seen", { daysOnMarket: 90 })]);
    expect(ids(o)).toEqual(["seen"]);
    expect(o.hidden_stale).toBe(1);
  });

  it("excludes a must-have the listing denies, keeps one it doesn't mention", () => {
    const o = run({ must_have: ["garage"] }, [listing("has", { has: ["garage"] }), listing("lacks", { lacks: ["garage"] }), listing("unknown")]);
    expect(ids(o)).toEqual(["has", "unknown"]);
    const unknown = o.homes.find((h) => h.id === "unknown")!;
    expect(unknown.watch_out).toContain("Garage: not stated in the listing");
    expect(o.homes[0]!.id).toBe("has"); // confirmed ranks above not stated
  });

  describe("must_have_strict (confirmed only)", () => {
    const homes = () => [listing("has", { has: ["garage"] }), listing("lacks", { lacks: ["garage"] }), listing("unknown")];

    it("excludes a home whose listing doesn't state the must-have with strict on, keeps it with strict off", () => {
      expect(ids(run({ must_have: ["garage"], must_have_strict: true }, homes()))).toEqual(["has"]);
      expect(ids(run({ must_have: ["garage"], must_have_strict: false }, homes()))).toEqual(["has", "unknown"]);
      expect(ids(run({ must_have: ["garage"] }, homes()))).toEqual(["has", "unknown"]);
    });

    it("applies to rental pets the same way", () => {
      const pets = [listing("dogs", { has: ["dog_ok"] }), listing("silent")];
      expect(ids(run({ pets: ["dog"], must_have_strict: true }, pets))).toEqual(["dogs"]);
      expect(ids(run({ pets: ["dog"] }, pets))).toEqual(["dogs", "silent"]);
    });

    it("says confirmed only on the receipt and carries the flag in the echo", () => {
      const o = run({ must_have: ["garage"], must_have_strict: true }, homes());
      expect(o.criteria.find((c) => c.field === "must_have:garage")).toEqual({
        field: "must_have:garage",
        ask: "Garage (confirmed only)",
        kind: "hard",
        status: "applied",
        note: "Confirmed only: homes that don't say are left out.",
      });
      expect(o.echo.must_have_strict).toBe(true);
    });

    it("counts an unstated tag as a near miss and offers dropping strict, with its args", () => {
      const o = run({ must_have: ["garage"], must_have_strict: true }, homes());
      expect(o.near_misses.map((h) => [h.id, h.misses])).toEqual([
        ["lacks", [{ field: "must_have:garage", label: "Listing says no garage" }]],
        ["unknown", [{ field: "must_have:garage", label: "Garage: not stated in the listing" }]],
      ]);
      // Dropping the garage would add both; dropping strict adds only the unstated one. Strict goes
      // first anyway: it keeps the garage and only lets in homes that don't say.
      expect(o.relaxation).toEqual({
        drop: "Confirmed only",
        field: "must_have_strict",
        also: undefined,
        adds: 1,
        args: { mode: "rent", place: "Zilker", must_have: ["garage"] },
      });
      const silent = run({ must_have: ["garage"], must_have_strict: true }, [listing("has", { has: ["garage"] }), listing("unknown")]);
      expect(silent.relaxation).toEqual({
        drop: "Confirmed only",
        field: "must_have_strict",
        also: undefined,
        adds: 1,
        args: { mode: "rent", place: "Zilker", must_have: ["garage"] },
      });
    });

    it("offers dropping strict before a tag even when dropping the tag adds more, on the demo data", () => {
      const r = searchHomes({ mode: "rent", place: "Austin, TX", max_price: 1700, beds_min: 1, must_have: ["fenced_yard"], must_have_strict: true });
      if (!r.ok) throw new Error(r.message);
      const o = r.output;
      expect(o.total_matches).toBeLessThan(3);
      const { must_have_strict: _, ...loose } = o.echo;
      const dropTag = searchHomes({ ...loose, must_have: [] });
      const dropStrict = searchHomes(loose);
      if (!dropTag.ok || !dropStrict.ok) throw new Error("search failed");
      expect(dropTag.output.total_matches).toBeGreaterThan(dropStrict.output.total_matches);
      expect(o.relaxation).toMatchObject({ field: "must_have_strict", also: undefined, args: loose });
      expect(o.relaxation!.adds).toBe(dropStrict.output.total_matches - o.total_matches);
    });

    it("finds at least 3 Austin rentals at $2,500 or less, 2+ bd, that confirm a fenced yard", () => {
      const r = searchHomes({ mode: "rent", place: "Austin, TX", max_price: 2500, beds_min: 2, must_have: ["fenced_yard"], must_have_strict: true });
      if (!r.ok) throw new Error(r.message);
      expect(r.output.total_matches).toBeGreaterThanOrEqual(3);
      expect(r.output.homes.length).toBeGreaterThanOrEqual(3);
      for (const h of r.output.homes) expect(h.matched.find((c) => c.field === "must_have:fenced_yard")?.status).not.toBe("not_stated");
    });

    it("marks strict as changing nothing when there is no tag to confirm", () => {
      const o = run({ must_have_strict: true }, [listing("a")]);
      expect(ids(o)).toEqual(["a"]);
      expect(o.criteria.find((c) => c.field === "must_have_strict")?.status).toBe("unverified");
    });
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

  it("returns each checked commute anchor's place and coordinates, so the map can show it", () => {
    const ut = ANCHORS.find((a) => a.name === "UT Austin")!;
    const o = run({ place: "Austin, TX", commute: [{ to: "ut", max_minutes: 30 }] }, [listing("near")]);
    expect(o.commute_anchors).toEqual([{ name: "UT Austin", short: "UT Austin", lat: ut.lat, lng: ut.lng }]);
    // A short name is used where the full one is too long for a pin.
    const stanford = run({ place: "Palo Alto", commute: [{ to: "Stanford", max_minutes: 25 }] }, [listing("pa", { city: "Palo Alto", neighborhood: "Palo Alto", zip: "94301" })]);
    expect(stanford.commute_anchors[0]).toMatchObject({ name: "Stanford University", short: "Stanford" });
  });

  it("returns no commute anchor without a commute limit, or when the place is unknown", () => {
    expect(run({}, [listing("a")]).commute_anchors).toEqual([]);
    expect(run({ commute: [{ to: "my mom's house", max_minutes: 5 }] }, [listing("a")]).commute_anchors).toEqual([]);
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
    if (!r.ok) expect(r.message).toMatch(/Austin, TX; SF Peninsula, CA; South Bay, CA/);
  });

  it("is deterministic", () => {
    const list = Array.from({ length: 8 }, (_, i) => listing(`h${i}`, { price: 1800 + i * 10 }));
    expect(run({ nice_to_have: ["pool"] }, list)).toEqual(run({ nice_to_have: ["pool"] }, list));
  });
});
