import { describe, expect, it } from "vitest";
import { searchHomes } from "../../src/core/search.js";
import type { SearchInput } from "../../src/core/schemas.js";
import { listing, sourceOf } from "../helpers/fixtures.js";

// Seen live in ChatGPT: "allows dogs" sent both as must_have dog_ok and as pets: ["dog"].
const both: SearchInput = { mode: "rent", place: "Austin, TX", must_have: ["dog_ok"], pets: ["dog"] };

describe("one ask made two ways", () => {
  it("gives a dog ask sent as a must-have and as a pet rule one receipt line and one chip", () => {
    const r = searchHomes(both);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const lines = r.output.criteria.filter((c) => c.field === "must_have:dog_ok" || c.field === "pets:dog");
    expect(lines.map((c) => c.field)).toEqual(["must_have:dog_ok"]);
    expect(r.output.homes.length).toBeGreaterThan(0);
    for (const h of r.output.homes) {
      const fields = h.matched.map((c) => c.field);
      expect(new Set(fields).size, fields.join(",")).toBe(fields.length);
      expect(fields.filter((f) => f.includes("dog"))).toHaveLength(1);
    }
  });

  it("keeps a pet rule sent on its own", () => {
    const r = searchHomes({ mode: "rent", place: "Austin, TX", pets: ["dog", "dog"] });
    expect(r.ok && r.output.criteria.filter((c) => c.field === "pets:dog")).toHaveLength(1);
  });

  it("drops the pet rule with the must-have, so relaxing it changes the results", () => {
    const source = sourceOf([listing("a", { has: ["dog_ok"] }), listing("b", { lacks: ["dog_ok"] })]);
    const r = searchHomes(both, source);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.output.total_matches).toBe(1);
    const drop = r.output.single_changes?.drops.find((c) => c.field === "must_have:dog_ok");
    expect(drop?.adds).toBe(1);
  });

  it("puts the year built on a search card when the listing gives one", () => {
    const source = sourceOf([listing("a", { yearBuilt: 2004 }), listing("b", {})]);
    const r = searchHomes({ mode: "rent", place: "Austin, TX" }, source);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const byId = Object.fromEntries(r.output.homes.map((h) => [h.id, h.yearBuilt]));
    expect(byId).toMatchObject({ a: 2004 });
  });
});
