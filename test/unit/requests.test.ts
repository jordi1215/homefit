import { describe, expect, it } from "vitest";
import { classifyRequest, DECLINE_COPY } from "../../src/core/requests.js";
import { searchInputShape } from "../../src/core/schemas.js";
import { searchHomes } from "../../src/core/search.js";
import { listing, sourceOf } from "../helpers/fixtures.js";

const PERSON_BASED = [
  "safe neighborhood",
  "low crime area",
  "good neighborhood",
  "a nice area",
  "family-friendly",
  "lots of families like ours",
  "people like us",
  "Christian community",
  "mostly white neighborhood",
  "Hispanic area",
  "young professionals",
  "no kids in the building",
  "not too diverse",
  "no section 8",
  "English-speaking neighbors",
];

const CHECKABLE = [
  "lots of natural light",
  "near a park",
  "walkable to groceries",
  "quiet street",
  "not on a busy road",
  "big backyard",
  "hardwood floors",
  "close to Caltrain",
  "south-facing",
  "white kitchen cabinets",
  "family room",
  "near an elementary school",
  "wheelchair accessible entrance",
  "room for a home gym",
  "good water pressure",
];

describe("fair housing", () => {
  it.each(PERSON_BASED)("declines %j", (text) => {
    expect(classifyRequest(text).kind).toBe("declined");
  });

  it.each(CHECKABLE)("does not decline %j", (text) => {
    expect(classifyRequest(text).kind).toBe("unsupported");
  });

  it("points free-text features at the matching filter", () => {
    expect(classifyRequest("a real garage, not a carport").note).toMatch(/Garage/);
  });
});

/** Words the decline copy might use for a filter, and the search_homes field that does it (null: no such filter). */
const FILTER_WORDS: [RegExp, keyof typeof searchInputShape | null][] = [
  [/flood/i, "avoid_flood_zone"],
  [/drive time|commute/i, "commute"],
  [/fenced yard|garage|pool|laundry/i, "must_have"],
  [/\bparks?\b/i, null],
  [/\bschools?\b/i, null],
  [/walk/i, null],
  [/errands?/i, null],
];
/** Wording that says a filter was put on this search. */
const CLAIMS = /\b(searching|filtering|filtered|applied|applying|added|adding)\b|\bnow\b/i;

describe("decline copy", () => {
  it("never names a filter the search did not apply", () => {
    const r = searchHomes({ mode: "rent", place: "Zilker", other_requests: ["safe neighborhood"] }, sourceOf([listing("a")]));
    if (!r.ok) throw new Error(r.message);
    const declined = r.output.criteria.find((c) => c.status === "declined");
    expect(declined?.note).toBe(DECLINE_COPY);
    // A declined ask puts no filter in its place: only mode and place ran.
    const applied = r.output.criteria.filter((c) => c.status !== "declined").map((c) => c.field);
    expect(applied).toEqual(["mode", "place"]);

    const named = FILTER_WORDS.filter(([re]) => re.test(DECLINE_COPY));
    expect(named.length).toBeGreaterThan(0);
    for (const [re, field] of named) {
      // Each filter it names is one search_homes really has...
      expect(field, `"${re.source}" has no search_homes filter`).not.toBeNull();
      expect(searchInputShape).toHaveProperty(field!);
      // ...and was not applied here, so the copy offers it and claims nothing.
      expect(applied).not.toContain(field);
    }
    expect(DECLINE_COPY).not.toMatch(CLAIMS);
    expect(DECLINE_COPY).toMatch(/\?$/);
  });

  it("fails the old copy, which claimed park, school and errand filters ran", () => {
    const old =
      "I don't filter on who lives nearby. I can filter on what's checkable, like flood zone, distance to a park or school, or walkable errands. Searching with those now.";
    expect(old).toMatch(CLAIMS);
    expect(FILTER_WORDS.some(([re, field]) => field === null && re.test(old))).toBe(true);
  });
});
