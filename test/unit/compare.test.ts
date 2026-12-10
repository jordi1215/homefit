import { describe, expect, it } from "vitest";
import { compareHomes } from "../../src/core/home.js";
import type { CompareOutput, SearchInput } from "../../src/core/schemas.js";
import { commuteMinutes, monthlyFor, searchHomes } from "../../src/core/search.js";
import { soleLeader, verdicts } from "../../src/core/verdict.js";
import { findAnchor } from "../../src/data/places.js";
import { defaultSource } from "../../src/data/source.js";
import type { Listing } from "../../src/types.js";
import { listing, sourceOf } from "../helpers/fixtures.js";

const downtown = findAnchor("Downtown Austin")!;

function run(ids: string[], opts: Parameters<typeof compareHomes>[1], src = defaultSource): CompareOutput {
  const r = compareHomes(ids, opts, src);
  if (!r.ok) throw new Error(r.message);
  return r.output;
}

/** Checks a verdict against the data: the home it names really is the only one ahead on that point. */
function assertBacked(homes: Listing[], i: number, basis: string) {
  const others = homes.filter((_, j) => j !== i);
  const me = homes[i]!;
  if (basis === "monthly") for (const o of others) expect(monthlyFor(me).total).toBeLessThan(monthlyFor(o).total);
  else if (basis.startsWith("commute:")) {
    const a = findAnchor(basis.slice("commute:".length))!;
    for (const o of others) expect(commuteMinutes(me, a)).toBeLessThan(commuteMinutes(o, a));
  } else if (basis === "space") {
    for (const o of others) {
      expect(me.beds).toBeGreaterThanOrEqual(o.beds);
      expect(me.sqft!).toBeGreaterThanOrEqual(o.sqft!);
      expect(me.beds > o.beds || me.sqft! > o.sqft!).toBe(true);
    }
  } else if (basis === "beds") for (const o of others) expect(me.beds).toBeGreaterThan(o.beds);
  else if (basis === "sqft") for (const o of others) expect(me.sqft!).toBeGreaterThan(o.sqft!);
  else if (basis === "baths") for (const o of others) expect(me.baths).toBeGreaterThan(o.baths);
  else if (basis === "fresh") for (const o of others) expect(me.daysOnMarket).toBeLessThan(o.daysOnMarket);
  else if (basis === "flood") {
    expect(me.flood.status === "ok" && !me.flood.value.high_risk).toBe(true);
    for (const o of others) expect(o.flood.status === "ok" && o.flood.value.high_risk).toBe(true);
  } else if (basis.startsWith("tag:")) {
    const tag = basis.slice(4) as keyof Listing["tags"];
    expect(me.tags[tag]).toMatchObject({ status: "ok", value: true });
    for (const o of others) expect(o.tags[tag]).not.toMatchObject({ status: "ok", value: true });
  } else expect(basis).toBe("none");
}

describe("verdicts", () => {
  it("soleLeader names one home only when it is strictly ahead and every value is known", () => {
    expect(soleLeader([3, 1, 2], "low")).toBe(1);
    expect(soleLeader([1, 1, 2], "low")).toBeUndefined();
    expect(soleLeader([900, undefined], "high")).toBeUndefined();
    expect(soleLeader([2, 3], "high")).toBe(1);
  });

  it("gives each home a different point it leads on, with the number behind it", () => {
    const homes = [
      listing("a", { price: 1800, beds: 2, sqft: 900, daysOnMarket: 30 }),
      listing("b", { price: 2400, beds: 3, sqft: 1400, daysOnMarket: 20 }),
      listing("c", { price: 2200, beds: 2, sqft: 850, daysOnMarket: 2 }),
    ];
    const v = verdicts(homes, []);
    expect(v.map((x) => x.label)).toEqual([
      "Best for lowest monthly cost: $1,800/mo",
      "Best for space: 3 bd, 1,400 sq ft",
      "Best for a fresh listing: 2 days on the market",
    ]);
    v.forEach((x, i) => assertBacked(homes, i, x.basis));
  });

  it("puts what the search asked about first: a commute limit beats lowest cost", () => {
    const near = listing("near", { price: 2500, lat: downtown.lat, lng: downtown.lng });
    const far = listing("far", { price: 1500, lat: downtown.lat + 0.2, lng: downtown.lng });
    const third = listing("mid", { price: 1400, lat: downtown.lat + 0.1, lng: downtown.lng, beds: 3 });
    const criteria: SearchInput = { mode: "rent", place: "Austin, TX", commute: [{ to: "Downtown Austin", max_minutes: 40 }] };
    const v = verdicts([far, near, third], [downtown], criteria);
    expect(v[1]!.label).toMatch(/^Best for the shortest commute to Downtown Austin: ~\d+ min drive$/);
    expect(v[2]!.basis).toBe("monthly");
  });

  it("claims nothing on a tie, and a home that leads on nothing says so", () => {
    // Identical homes: every point ties.
    const twins = [listing("a"), listing("b")];
    const v = verdicts(twins, []);
    expect(v.map((x) => x.basis)).toEqual(["none", "none"]);
    expect(v[0]!.label).toBe("No clear edge here: 2 bd, $2,000/mo");
    expect(v[1]!.label).toBe("No clear edge here: 2 bd, $2,000/mo (b)");
  });

  it("names a feature only when one home alone lists it", () => {
    const homes = [listing("a", { has: ["garage"], price: 2100 }), listing("b", { lacks: ["garage"], price: 2000 })];
    const v = verdicts(homes, [], { mode: "rent", place: "Zilker", must_have: ["garage"] });
    expect(v[0]).toEqual({ basis: "tag:garage", label: "Best for a garage: the only listing that confirms it" });
    expect(v[1]!.basis).toBe("monthly");
  });

  it("skips a verdict about a pet the search didn't name when it named one", () => {
    const homes = [listing("a", { price: 2000, has: ["cat_ok"] }), listing("b", { price: 2100, has: ["cat_ok"] }), listing("c", { price: 2200, has: ["cat_ok", "dog_ok"] })];
    // b and c tie on days on market so only cost and pets could separate them.
    expect(verdicts(homes, [])[2]!.basis).toBe("tag:dog_ok");
    const v = verdicts(homes, [], { mode: "rent", place: "Zilker", pets: ["cat"] });
    expect(v.map((x) => x.basis)).toEqual(["monthly", "none", "none"]);
  });

  it("does not call a home the most spacious when its square footage is unknown", () => {
    const homes = [listing("a", { beds: 4, sqft: undefined, price: 3000 }), listing("b", { beds: 3, sqft: 1500, price: 2000 })];
    const v = verdicts(homes, []);
    expect(v[0]).toEqual({ basis: "beds", label: "Best for bedrooms: 4 bd" });
  });

  it("is unique and backed by the data on every 2- and 3-home compare of real demo results", () => {
    const searches: SearchInput[] = [
      { mode: "rent", place: "Austin, TX", max_price: 2600, beds_min: 2, pets: ["dog"], commute: [{ to: "Downtown Austin", max_minutes: 25 }] },
      { mode: "buy", place: "Austin, TX", beds_min: 3 },
      { mode: "buy", place: "SF Peninsula", must_have: ["garage"], avoid_flood_zone: true },
      { mode: "rent", place: "SF Peninsula", nice_to_have: ["in_unit_laundry"], commute: [{ to: "Stanford", max_minutes: 30 }] },
    ];
    let checked = 0;
    for (const input of searches) {
      const r = searchHomes({ ...input, limit: 10 });
      if (!r.ok) throw new Error(r.message);
      const ids = r.output.homes.map((h) => h.id);
      for (let k = 0; k + 1 < ids.length; k++) {
        for (const set of [ids.slice(k, k + 2), ids.slice(k, k + 3)].filter((s) => s.length >= 2)) {
          const o = run(set, { criteria: r.output.echo });
          const labels = o.homes.map((h) => h.verdict.label);
          expect(new Set(labels).size, labels.join(" / ")).toBe(labels.length);
          const listings = set.map((id) => defaultSource.byId(id)!);
          o.homes.forEach((h, i) => assertBacked(listings, i, h.verdict.basis));
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(20);
  });
});

describe("compareHomes", () => {
  it("without criteria: monthly cost and verdicts, no chips, no commute", () => {
    const o = run(["sfp-buy-001", "sfp-buy-002"], {});
    expect(o.with_criteria).toBe(false);
    for (const h of o.homes) {
      expect(h.matched).toEqual([]);
      expect(h.misses).toEqual([]);
      expect(h.commute).toEqual([]);
      expect(h.monthly.total).toBe(monthlyFor(defaultSource.byId(h.id)!).total);
      expect(h.monthly.parts.principal_interest).toBeGreaterThan(0);
      expect(h.verdict.label.length).toBeGreaterThan(0);
    }
  });

  it("with commute_to only: drive time per home and a row for it", () => {
    const o = run(["sfp-buy-001", "sfp-buy-002"], { commuteTo: "Stanford" });
    expect(o.homes[0]!.commute).toEqual([{ to: "Stanford University", minutes: expect.any(Number) }]);
    expect(o.rows.map((r) => r.label)).toContain("Drive to Stanford University (est.)");
  });

  it("with criteria: each column gets the same chips as its result card, and the criteria's commute", () => {
    const input: SearchInput = { mode: "rent", place: "Austin, TX", max_price: 2600, beds_min: 2, pets: ["dog"], commute: [{ to: "UT Austin", max_minutes: 30 }] };
    const r = searchHomes(input);
    if (!r.ok) throw new Error(r.message);
    const top = r.output.homes.slice(0, 3);
    const o = run(
      top.map((h) => h.id),
      { criteria: r.output.echo },
    );
    expect(o.with_criteria).toBe(true);
    o.homes.forEach((h, i) => {
      expect(h.matched).toEqual(top[i]!.matched);
      expect(h.misses).toEqual([]);
      expect(h.commute).toEqual([{ to: "UT Austin", minutes: top[i]!.commute_min![0] }]);
    });
  });

  it("drops the chip for a criterion a home fails, and lists it under misses", () => {
    const src = sourceOf([listing("cheap", { price: 1900, has: ["garage"] }), listing("pricey", { price: 3200, lacks: ["garage"] })]);
    const o = run(["cheap", "pricey"], { criteria: { mode: "rent", place: "Zilker", max_price: 3000, must_have: ["garage"] } }, src);
    expect(o.homes[0]!.matched.map((c) => c.label)).toEqual(["$1,900 ≤ $3,000", "Garage"]);
    expect(o.homes[0]!.misses).toEqual([]);
    expect(o.homes[1]!.matched.some((c) => c.field === "max_price" || c.field === "must_have:garage")).toBe(false);
    expect(o.homes[1]!.misses).toEqual(["Rent up to $3,000/mo", "Garage"]);
  });

  it("dedupes commute_to and a commute criterion to the same place", () => {
    const o = run(["atx-rent-006", "atx-rent-021"], {
      commuteTo: "UT",
      criteria: { mode: "rent", place: "Austin, TX", commute: [{ to: "UT Austin", max_minutes: 30 }] },
    });
    expect(o.homes[0]!.commute.map((c) => c.to)).toEqual(["UT Austin"]);
    expect(o.rows.filter((r) => r.label.startsWith("Drive to"))).toHaveLength(1);
  });
});
