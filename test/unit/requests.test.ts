import { describe, expect, it } from "vitest";
import { classifyRequest } from "../../src/core/requests.js";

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
