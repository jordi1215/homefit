import { describe, expect, it } from "vitest";
import { findAnchor, type Anchor } from "../../src/data/places.js";
import { commuteMinutes } from "../../src/core/search.js";

const at = (lat: number, lng: number) => ({ lat, lng });
const anchor = (name: string): Anchor => findAnchor(name)!;
/** A city center as a commute target. */
const center = (lat: number, lng: number): Anchor => ({ name: "city center", aliases: [], metro: "sf_peninsula", lat, lng });
const downtownAustin = anchor("Downtown Austin");

// Typical drive times between city centers, from Uber's published route averages (checked Dec 10, 2026).
// The estimate is straight-line distance, so it should land within a few minutes, not match exactly.
describe("commute estimate against real drive times", () => {
  it.each([
    ["San Mateo → Stanford", at(37.563, -122.3255), anchor("Stanford"), 26],
    ["Burlingame → Stanford", at(37.5841, -122.3661), anchor("Stanford"), 32],
    ["Mountain View → Stanford", at(37.3861, -122.0839), anchor("Stanford"), 19],
    ["San Francisco → Stanford", at(37.7749, -122.4194), anchor("Stanford"), 51],
    ["Daly City → San Francisco", at(37.6879, -122.4702), center(37.7749, -122.4194), 17],
    ["Round Rock → Austin", at(30.5083, -97.6789), downtownAustin, 30],
  ] as const)("%s is about %d min", (_, from, to, real) => {
    expect(Math.abs(commuteMinutes(from, to) - real)).toBeLessThanOrEqual(5);
  });

  it("a short trip across town stays a few minutes", () => {
    expect(commuteMinutes(at(30.2609, -97.7645), downtownAustin)).toBeLessThanOrEqual(10);
  });

  it("never returns less than the start-up minutes, and grows with distance", () => {
    expect(commuteMinutes(downtownAustin, downtownAustin)).toBe(3);
    const near = commuteMinutes(at(30.3, -97.74), downtownAustin);
    const far = commuteMinutes(at(30.5, -97.68), downtownAustin);
    expect(far).toBeGreaterThan(near);
  });
});
