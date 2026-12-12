import { describe, expect, it } from "vitest";
import { resolvePlace } from "../../src/core/place.js";
import { listing } from "../helpers/fixtures.js";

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

describe("resolvePlace with listings", () => {
  const oak = listing("oak", { city: "Oakland", state: "CA", metro: "sf_peninsula", lat: 37.8044, lng: -122.2712 });
  const mv = listing("mv", { city: "Mountain View", state: "CA", metro: "sf_peninsula", lat: 37.3861, lng: -122.0839 });
  const listings = [oak, mv];

  it("resolves a city that has listings but no gazetteer neighborhood", () => {
    const r = resolvePlace("Oakland, CA", listings);
    expect(r.ok && r.label).toBe("Oakland, CA");
    expect(r.ok && r.test(oak)).toBe(true);
    expect(r.ok && r.test(mv)).toBe(false);
  });

  it("doesn't take a same-named city in another state", () => {
    expect(resolvePlace("Oakland, MD", listings).ok).toBe(false);
  });

  it("keeps East Bay cities out of a Peninsula search, and in a Bay Area one", () => {
    const pen = resolvePlace("SF Peninsula", listings);
    expect(pen.ok && listings.filter(pen.test).map((l) => l.id)).toEqual(["mv"]);
    const bay = resolvePlace("Bay Area", listings);
    expect(bay.ok && listings.filter(bay.test).map((l) => l.id)).toEqual(["oak", "mv"]);
  });
});
