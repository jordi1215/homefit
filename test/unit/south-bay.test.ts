import { describe, expect, it } from "vitest";
import { resolvePlace } from "../../src/core/place.js";
import { searchHomes } from "../../src/core/search.js";
import { metroFor } from "../../src/data/places.js";
import { listing, sourceOf } from "../helpers/fixtures.js";

// The third covered area: Cupertino and the cities around it, real listings only.
const at = (id: string, city: string, lat: number, lng: number) =>
  listing(id, { city, state: "CA", zip: "95014", metro: metroFor(city, "sf_peninsula"), neighborhood: city, lat, lng });
const cupertino = at("cup", "Cupertino", 37.3231, -122.0325);
const sunnyvale = at("sun", "Sunnyvale", 37.3688, -122.0363);
const sanJose = at("sj", "San Jose", 37.301, -121.899);
const paloAlto = at("pa", "Palo Alto", 37.4445, -122.1605);
const source = sourceOf([cupertino, sunnyvale, sanJose, paloAlto]);

describe("the South Bay", () => {
  it.each([
    ["Cupertino, CA", "Cupertino, CA [applied]"],
    ["San Jose", "San Jose, CA [applied]"],
    ["Willow Glen", "Willow Glen, San Jose [applied]"],
    ["South Bay", "South Bay, CA [applied]"],
    ["near Apple Park", "Near Apple Park (Cupertino) [approximated]"],
    ["95014", "ZIP 95014 [applied]"],
  ])("%s → %s", (q, want) => {
    const r = resolvePlace(q);
    expect(r.ok ? `${r.label} [${r.status}]` : r.message).toBe(want);
  });

  it("files South Bay cities under the South Bay whichever fetch found them, and leaves the rest alone", () => {
    expect(metroFor("Cupertino", "sf_peninsula")).toBe("south_bay");
    expect(metroFor("Mountain View", "south_bay")).toBe("sf_peninsula");
    expect(metroFor("Round Rock", "austin")).toBe("austin");
  });

  it("keeps South Bay homes out of a Peninsula search, and Peninsula homes out of a South Bay one", () => {
    const ids = (place: string) => {
      const r = searchHomes({ mode: "rent", place }, source);
      return r.ok ? r.output.homes.map((h) => h.id).sort() : r.message;
    };
    expect(ids("SF Peninsula")).toEqual(["pa"]);
    expect(ids("South Bay")).toEqual(["cup", "sj", "sun"]);
  });

  it("measures a commute to Apple Park and puts its pin on the map", () => {
    const r = searchHomes({ mode: "rent", place: "South Bay", commute: [{ to: "Apple Park", max_minutes: 20 }] }, source);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.output.commute_anchors.map((a) => a.name)).toEqual(["Apple Park (Cupertino)"]);
    expect(r.output.homes.map((h) => h.id)).toContain("cup");
  });
});
