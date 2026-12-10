import { describe, expect, it } from "vitest";
import { resolvePlace } from "../../src/core/place.js";

const label = (q: string) => {
  const r = resolvePlace(q);
  return r.ok ? `${r.label} [${r.status}]` : "ERROR";
};

describe("resolvePlace", () => {
  it.each([
    ["Austin, TX", "Austin, TX [applied]"],
    ["austin", "Austin, TX [applied]"],
    ["Zilker", "Zilker, Austin [applied]"],
    ["78704", "ZIP 78704 [applied]"],
    ["Palo Alto, CA", "Palo Alto, CA [applied]"],
    ["South San Francisco", "South San Francisco, CA [applied]"],
    ["near Caltrain Menlo Park", "Near Caltrain Menlo Park [approximated]"],
    ["near Stanford", "Near Stanford University [approximated]"],
    ["SF Peninsula", "SF Peninsula, CA [applied]"],
    ["Bay Area", "SF Peninsula, CA [approximated]"],
    ["Round Rock", "Round Rock, TX [applied]"],
    ["San Francisco, CA", "ERROR"],
    ["Brooklyn", "ERROR"],
    ["downtown sf", "Near Downtown San Francisco [approximated]"],
  ])("%s → %s", (q, want) => {
    expect(label(q)).toBe(want);
  });
});
