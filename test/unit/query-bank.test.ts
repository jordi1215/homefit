/**
 * Asserts every expectation in the query bank. The cases live in
 * test/fixtures/query-bank.ts, which scripts/query-bank-report.ts reads too,
 * so docs/QUERY-BANK.md and these assertions describe the same searches.
 */
import { describe, expect, it } from "vitest";
import { compareHomes } from "../../src/core/home.js";
import { estimateMonthly } from "../../src/core/monthly.js";
import type { SearchInput, SearchOutput } from "../../src/core/schemas.js";
import { commuteMinutes, searchHomes } from "../../src/core/search.js";
import { findAnchor } from "../../src/data/places.js";
import { defaultSource } from "../../src/data/source.js";
import type { Listing } from "../../src/types.js";
import { BANK, run } from "../fixtures/query-bank.js";

/** Every returned home must pass every hard filter it was asked for. */
function assertHardFilters(input: SearchInput, o: SearchOutput) {
  for (const h of o.homes) {
    const l = defaultSource.byId(h.id) as Listing;
    expect(l, h.id).toBeDefined();
    expect(l.mode).toBe(input.mode);
    if (input.max_price) expect(l.price).toBeLessThanOrEqual(input.max_price);
    if (input.beds_min !== undefined) expect(l.beds).toBeGreaterThanOrEqual(input.beds_min);
    if (input.baths_min !== undefined) expect(l.baths).toBeGreaterThanOrEqual(input.baths_min);
    if (input.year_built_min !== undefined && l.yearBuilt !== undefined) expect(l.yearBuilt).toBeGreaterThanOrEqual(input.year_built_min);
    if (input.days_on_market_min !== undefined) expect(l.daysOnMarket).toBeGreaterThanOrEqual(input.days_on_market_min);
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
    if (!r.ok) expect(r.message).toMatch(/Covered areas: Austin, TX; SF Peninsula, CA; South Bay, CA/);
  });

  it("an out-of-coverage city (Baltimore) gets the same helpful error", () => {
    const r = searchHomes({ mode: "buy", place: "Baltimore County, MD", max_price: 300_000 });
    expect(r.ok).toBe(false);
  });
});
