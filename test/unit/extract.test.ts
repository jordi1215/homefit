/**
 * Every sentence in this file was written here, for this test. No listing in
 * any source homefit reads carries description text, and none is given any:
 * these strings exercise the reader, and nothing in them is listing data.
 */
import { describe, expect, it } from "vitest";
import { getHome } from "../../src/core/home.js";
import { searchHomes } from "../../src/core/search.js";
import { askedFact, DESCRIPTION_SOURCE, extractFacts, withDescriptionFacts } from "../../src/data/extract.js";
import { defaultSource } from "../../src/data/source.js";
import { DESCRIPTION_ONLY_FACTS, TAGS, type DescriptionOnlyFact, type Fact, type Tag } from "../../src/types.js";
import { BANK, run } from "../fixtures/query-bank.js";
import { AS_OF, listing, sourceOf } from "../helpers/fixtures.js";

/** One sentence per tag, so a new tag fails this test until the reader has wording for it. */
const TAG_SENTENCE: Record<Tag, string> = {
  fenced_yard: "Fully fenced backyard for the dog.",
  adu: "Casita in back with its own entrance.",
  in_unit_laundry: "Washer/dryer in the unit.",
  garage: "Two-car garage off the alley.",
  single_story: "Single-story ranch, no steps at the door.",
  pool: "In-ground pool and a covered patio.",
  home_office: "Home office with a door off the entry.",
  no_hoa: "No HOA dues.",
  new_roof: "Brand-new roof this spring.",
  dog_ok: "Dogs welcome.",
  cat_ok: "Cats welcome.",
};

/** The same, for the facts no structured field carries. */
const FACT_SENTENCE: Record<DescriptionOnlyFact, string> = {
  fireplace: "Wood-burning fireplace in the living room.",
  hardwood_floors: "Refinished oak floors.",
  no_carpet: "No carpet anywhere in the house.",
  primary_bed_main: "Primary suite is on the main floor.",
  rv_parking: "RV gate on the side.",
  no_broker_fee: "No broker fee.",
};

interface Case {
  /** Written for this test. */
  text: string;
  /** Every fact the reader should state, as [fact, value, the exact words it quotes]. */
  facts: [Fact, boolean, string][];
}

const NEGATED: Case[] = [
  { text: "No garage, but there is a carport.", facts: [["garage", false, "No garage"]] },
  { text: "Sorry, no pets.", facts: [["dog_ok", false, "no pets"], ["cat_ok", false, "no pets"]] },
  { text: "The home does not have a fenced yard.", facts: [["fenced_yard", false, "The home does not have a fenced yard"]] },
  {
    text: "Two-story floor plan with all bedrooms upstairs.",
    facts: [
      ["single_story", false, "Two-story floor plan with all bedrooms upstairs"],
      ["primary_bed_main", false, "Two-story floor plan with all bedrooms upstairs"],
    ],
  },
  { text: "HOA: $250/mo covers the front lawn.", facts: [["no_hoa", false, "HOA: $250/mo covers the front lawn"]] },
  { text: "Carpet in all three bedrooms.", facts: [["no_carpet", false, "Carpet in all three bedrooms"]] },
  { text: "Cats only.", facts: [["dog_ok", false, "Cats only"]] },
  { text: "Unfenced lot.", facts: [["fenced_yard", false, "Unfenced lot"]] },
  { text: "Without a garage, parking is on the street.", facts: [["garage", false, "Without a garage"]] },
];

/** A negation reaches the words beside it, not past the "and" that starts the next claim. */
const SCOPED: Case[] = [
  { text: "No steps and a fully fenced yard.", facts: [["fenced_yard", true, "No steps and a fully fenced yard"]] },
  { text: "Fenced yard, no pool, pets welcome, primary bedroom upstairs.", facts: [["fenced_yard", true, "Fenced yard"], ["pool", false, "no pool"], ["dog_ok", true, "pets welcome"], ["cat_ok", true, "pets welcome"], ["primary_bed_main", false, "primary bedroom upstairs"]] },
  { text: "No attached two-car garage.", facts: [["garage", false, "No attached two-car garage"]] },
];

/** Wording one reading does not explain. The reader says nothing rather than guess. */
const AMBIGUOUS = [
  "Room to build an ADU.",
  "Zoned for an ADU.",
  "Detached casita is not included in the sale.",
  "Shared laundry in the building.",
  "Washer/dryer hookups in the hall closet.",
  "Needs a new roof.",
  "Dogs ok with breed restrictions.",
  "Small dogs only.",
  "Pets considered case-by-case.",
  "Partially fenced yard.",
  "Engineered hardwood floors.",
  "Wood-look vinyl plank floors throughout.",
  "Not a two-story home.",
  "Decorative fireplace only.",
  "The garage was converted to a playroom.",
];

/** Words that name something else. A wrong yes here would send someone to a viewing for nothing. */
const PRECISION = [
  "Great spot for a garage sale.",
  "Half a block from the pool hall.",
  "Access to the community pool and clubhouse.",
  "Rooftop pool two streets over.",
  "Leasing office is open until five.",
  "Coin-operated laundry on site.",
  "Laundry facilities in the building.",
  "Pool table stays with the house.",
];

/** Two parts of one description that disagree. Neither wins. */
const DISAGREES = ["Fenced yard in back. No fence along the alley.", "No broker fee for the first tenant. Broker fee is one month's rent.", "No carpet downstairs. New carpet in all the bedrooms."];

function facts(text: string): [Fact, boolean, string][] {
  return extractFacts(text).map((f) => [f.fact, f.value, f.evidence]);
}

describe("reading facts out of description text", () => {
  it("reads every tag from wording that states it", () => {
    for (const tag of TAGS) {
      const read = extractFacts(TAG_SENTENCE[tag]).find((f) => f.fact === tag);
      expect(read, `${tag} in "${TAG_SENTENCE[tag]}"`).toMatchObject({ fact: tag, value: true });
    }
  });

  it("reads every description-only fact from wording that states it", () => {
    for (const fact of DESCRIPTION_ONLY_FACTS) {
      const read = extractFacts(FACT_SENTENCE[fact]).find((f) => f.fact === fact);
      expect(read, `${fact} in "${FACT_SENTENCE[fact]}"`).toMatchObject({ fact, value: true });
    }
  });

  it.each(NEGATED)("reads a no out of $text", ({ text, facts: want }) => {
    expect(facts(text)).toEqual(want);
  });

  it.each(SCOPED)("keeps a negation to its own claim in $text", ({ text, facts: want }) => {
    expect(facts(text)).toEqual(want);
  });

  it.each(AMBIGUOUS)("says nothing about %s", (text) => {
    expect(facts(text)).toEqual([]);
  });

  it.each(PRECISION)("is not fooled by %s", (text) => {
    expect(facts(text)).toEqual([]);
  });

  it.each(DISAGREES)("drops a fact its own text disagrees about: %s", (text) => {
    expect(facts(text)).toEqual([]);
  });

  it("quotes words that are in the text, every time", () => {
    const all = [...NEGATED, ...SCOPED].map((c) => c.text).concat(Object.values(TAG_SENTENCE), Object.values(FACT_SENTENCE));
    for (const text of all) {
      for (const f of extractFacts(text)) expect(text, `evidence for ${f.fact}`).toContain(f.evidence);
    }
  });

  it("quotes the whole claim when it is short, and only the words that carry the fact when it runs long", () => {
    const short = "Fully fenced backyard with pecan trees.";
    const long =
      "This beautifully updated single-family home features an enormous professionally landscaped and fully fenced backyard with mature pecan trees";
    expect(facts(short)).toEqual([["fenced_yard", true, short.replace(".", "")]]);
    expect(facts(long)).toEqual([["fenced_yard", true, "fenced backyard"]]);
    expect(long).toContain("fenced backyard");
  });

  it("drops the conjunction a clause opens with", () => {
    expect(facts("Refinished oak floors, and no carpet anywhere.")).toEqual([
      ["hardwood_floors", true, "Refinished oak floors"],
      ["no_carpet", true, "no carpet anywhere"],
    ]);
  });

  it("reads a free-text ask with the same vocabulary, and only for facts no field covers", () => {
    expect(askedFact("fireplace")).toMatchObject({ fact: "fireplace", value: true });
    expect(askedFact("wood floors")).toMatchObject({ fact: "hardwood_floors", value: true });
    expect(askedFact("no carpet anywhere")).toMatchObject({ fact: "no_carpet", value: true });
    expect(askedFact("RV gate")).toMatchObject({ fact: "rv_parking", value: true });
    expect(askedFact("primary bedroom on the main floor")).toMatchObject({ fact: "primary_bed_main", value: true });
    expect(askedFact("no broker fee")).toMatchObject({ fact: "no_broker_fee", value: true });
    // Tags have a must_have field of their own, and these ask for nothing the reader knows.
    for (const ask of ["fenced yard for the dog", "big yard", "cottage-like feel", "not a carport", "good school district", "fee simple, no leasehold", "70 lb dog"]) {
      expect(askedFact(ask), ask).toBeUndefined();
    }
  });
});

describe("over the query bank", () => {
  /**
   * The asks in `docs/QUERY-BANK.md` that come back not checked today and that
   * this reader would answer from description text. The README names this list,
   * so a change to the vocabulary that moves it fails here first.
   */
  it("would answer six of the asks it cannot check today, on rows 1, 3, 6, 21 and 22", () => {
    const covered = BANK.flatMap((c) =>
      run(c.input)
        .criteria.filter((cr) => cr.field.startsWith("other_requests:") && cr.status === "unsupported")
        .flatMap((cr) => {
          const f = askedFact(cr.ask);
          return f ? [[c.n, cr.ask, f.fact]] : [];
        }),
    );
    expect(covered).toEqual([
      [1, "fireplace", "fireplace"],
      [1, "wood floors", "hardwood_floors"],
      [3, "RV gate", "rv_parking"],
      [6, "no carpet anywhere", "no_carpet"],
      [21, "primary bedroom on the main floor", "primary_bed_main"],
      [22, "no broker fee", "no_broker_fee"],
    ]);
  });
});

const DESCRIBED = "Fully fenced backyard. Wood-burning fireplace in the living room. No HOA dues.";

describe("wired in at the data boundary", () => {
  it("fills a tag the structured data left open, and says which words filled it", () => {
    const [l] = sourceOf([listing("a", { description: DESCRIBED })]).all();
    expect(l!.tags.fenced_yard).toEqual({ status: "ok", value: true, source: `${DESCRIPTION_SOURCE}: "Fully fenced backyard"`, asOf: AS_OF });
    expect(l!.descriptionFacts?.map((f) => f.fact)).toEqual(["fenced_yard", "no_hoa", "fireplace"]);
  });

  it("never overwrites a structured field", () => {
    const [l] = sourceOf([listing("a", { lacks: ["fenced_yard"], description: DESCRIBED })]).all();
    expect(l!.tags.fenced_yard).toEqual({ status: "ok", value: false, source: "fixture", asOf: AS_OF });
    expect(l!.descriptionFacts?.find((f) => f.fact === "fenced_yard")).toMatchObject({ value: true });
  });

  it("fills a slot the source could not check", () => {
    const l = withDescriptionFacts(listing("a", { description: DESCRIBED, tags: { fenced_yard: { status: "unverified", reason: "not in this feed" } } }));
    expect(l.tags.fenced_yard).toMatchObject({ status: "ok", value: true });
  });

  it("leaves a listing with no description exactly as it was", () => {
    const plain = listing("a");
    expect(withDescriptionFacts(plain)).toBe(plain);
    expect(plain.descriptionFacts).toBeUndefined();
  });

  it("reads nothing from the demo listings, because none of them has description text", () => {
    const all = defaultSource.all();
    expect(all.length).toBeGreaterThan(100);
    expect(all.filter((l) => l.description !== undefined)).toEqual([]);
    expect(all.filter((l) => l.descriptionFacts !== undefined)).toEqual([]);
  });
});

const described = (over: Parameters<typeof listing>[1] = {}) => listing("desc", { description: DESCRIBED, ...over });
type Search = Parameters<typeof searchHomes>[0];
const search = (input: Search, listings = [described()]) => {
  const r = searchHomes(input, sourceOf(listings));
  if (!r.ok) throw new Error(r.message);
  return r.output;
};

describe("wired into the search", () => {
  const ask: Search = { mode: "rent", place: "Austin, TX", other_requests: ["fireplace"] };

  it("answers a free-text ask it can read, instead of marking it not checked", () => {
    const c = search(ask).criteria.find((x) => x.field === "other_requests:fireplace");
    expect(c).toMatchObject({ ask: "fireplace", kind: "soft", status: "approximated" });
    expect(c!.note).toContain("listing description");
  });

  it("leaves the same ask not checked when the listings carry no description", () => {
    const c = search(ask, [listing("plain")]).criteria.find((x) => x.field === "other_requests:fireplace");
    expect(c).toMatchObject({ kind: "unsupported", status: "unsupported" });
  });

  it("puts the fact on a chip and the words on the card", () => {
    const [home] = search(ask).homes;
    expect(home!.matched).toContainEqual({ field: "other_requests:fireplace", label: "Fireplace", status: "met" });
    expect(home!.why_match).toContain('Fireplace (listing description: "Wood-burning fireplace in the living room")');
  });

  it("warns on a card whose description answers the other way", () => {
    const [home] = search({ ...ask, other_requests: ["no carpet"] }, [described({ description: "Wall-to-wall carpet in the bedrooms." })]).homes;
    expect(home!.matched.some((c) => c.field === "other_requests:no carpet")).toBe(false);
    expect(home!.watch_out).toContain('"no carpet": the listing description says "Wall-to-wall carpet in the bedrooms"');
  });

  it("ranks a home whose description answers the ask above one that says nothing", () => {
    const quiet = listing("quiet", { description: "Close to the park." });
    const ids = search(ask, [quiet, described()]).homes.map((h) => h.id);
    expect(ids).toEqual(["desc", "quiet"]);
  });

  it("lets a tag read from the description satisfy a must-have, and credits it on the card", () => {
    const out = search({ mode: "rent", place: "Austin, TX", must_have: ["fenced_yard"], must_have_strict: true }, [described(), listing("plain")]);
    expect(out.homes.map((h) => h.id)).toEqual(["desc"]);
    expect(out.homes[0]!.why_match).toContain('Fenced yard (listing description: "Fully fenced backyard")');
  });

  it("declines a fair-housing ask whatever words it uses", () => {
    const c = search({ ...ask, other_requests: ["safe neighborhood with a fireplace"] }).criteria.find((x) => x.field.startsWith("other_requests:"));
    expect(c).toMatchObject({ status: "declined" });
  });

  it("lists a description-only fact as its own check on the detail view", () => {
    const r = getHome("desc", sourceOf([described()]));
    if (!r.ok) throw new Error(r.message);
    expect(r.output.checks).toContainEqual({
      label: "Fireplace",
      value: "Yes",
      status: "ok",
      source: `${DESCRIPTION_SOURCE}: "Wood-burning fireplace in the living room"`,
      asOf: AS_OF,
    });
  });
});
