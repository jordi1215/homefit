import { DESCRIPTION_ONLY_FACTS, TAGS, type Checked, type DescriptionFact, type DescriptionOnlyFact, type Fact, type Listing, type Tag } from "../types.js";

/**
 * Reads facts out of a listing's description text, with the words that say so.
 *
 * This is the stage HiringCafe runs over job posts: the filterable fields come
 * out of the prose. It is rule-based and runs in process on purpose. No model
 * call and no network, so it gives the same answer every run, costs nothing per
 * listing, and every fact it states carries the exact span it came from, which a
 * user can check and a reviewer can diff.
 *
 * **Precision over recall.** A rule fires only on wording that one reading
 * explains. Hedged, second-hand or self-contradicting text ("room to build an
 * ADU", "community pool", "wood-look vinyl", "needs a new roof") reads as
 * nothing, not as a guess, and a fact two parts of one description disagree
 * about is dropped. Listings "emphasize favorable attributes and omit
 * unfavorable ones systematically" (`notes/research/03-enrichment.md` §10), so
 * an unstated feature may still be there: a miss costs the user a chip, and a
 * wrong yes costs them a viewing. "Not stated" is a true answer here.
 *
 * Nothing in this file knows about search. The data boundary
 * (`SnapshotSource`) calls `withDescriptionFacts` once per load, and the facts
 * ride on the listing from there.
 */

/** What a description's source is called wherever a filled tag shows its provenance. */
export const DESCRIPTION_SOURCE = "listing description";

/** How much of a long sentence one quote may carry. Third-party text, so it is capped at the boundary, as every echoed string in `schemas.ts` is. */
const EVIDENCE_MAX = 80;

/** How many words may sit between a negation and the words it negates. */
const CUE_WORDS = 3;

interface Patterns {
  /** Wording that states the fact. */
  yes: RegExp[];
  /** Wording that states the opposite outright, where no negation word carries it ("two-story" for `single_story`). */
  no?: RegExp[];
  /** Wording that makes the sentence unreadable either way. One hit and the rule abstains. */
  unless?: RegExp[];
}

/**
 * The whole vocabulary, one entry per fact, in the order facts come back.
 * Typed over `Fact`, so a new tag fails the typecheck until it is given a rule
 * here (an empty `yes` is a fine answer for a tag prose never states plainly).
 */
const RULES: Record<Fact, Patterns> = {
  fenced_yard: {
    yes: [/\bfenced[- ]?(?:in )?(?:back\s?)?yard\b/i, /\bfenced lot\b/i, /\b(?:back\s?yard|yard|lot) is fenced\b/i, /\bfully[- ]fenced\b/i, /\bprivacy[- ]fenced\b/i],
    no: [/\bunfenced\b/i, /\bno (?:fence|fencing)\b/i, /\byard is not fenced\b/i],
    unless: [/\bpartially fenced\b/i, /\bfence (?:needs|is in poor)\b/i],
  },
  adu: {
    yes: [
      /\badu\b/i,
      /\bcasita\b/i,
      /\bguest (?:house|cottage|suite|quarters)\b/i,
      /\b(?:mother|father)?[- ]?in[- ]law (?:suite|unit|apartment|quarters)\b/i,
      /\bgranny (?:flat|unit)\b/i,
      /\bgarage apartment\b/i,
      /\bdetached (?:studio|cottage)\b/i,
      /\bsecond(?:ary)? (?:dwelling|living) unit\b/i,
    ],
    unless: [/\broom (?:to|for) (?:build|add)\b/i, /\badu[- ](?:eligible|ready|potential|possible)\b/i, /\b(?:potential|zoned|permit) for an? adu\b/i, /\bcould (?:add|build)\b/i],
  },
  in_unit_laundry: {
    yes: [/\bin[- ](?:unit|home) laundry\b/i, /\blaundry in (?:the )?unit\b/i, /\bw\/d in[- ]unit\b/i, /\bwasher\s*(?:\/|and|&|\+)?\s*dryer\b/i],
    no: [/\bno (?:washer|laundry)\b/i],
    unless: [
      /\b(?:shared|communal|common|on[- ]?site|coin[- ]op(?:erated)?|building|complex) laundry\b/i,
      /\blaundry (?:room|facilit\w+) (?:on|in) (?:the )?(?:site|building|premises|complex)\b/i,
      /\bhook[- ]?ups?\b/i,
      /\blaundromat\b/i,
    ],
  },
  garage: {
    yes: [/\b(?:\d+|one|two|three|four|single|double|tandem|attached|detached|oversized)[- ]car garage\b/i, /\bgarage\b(?!\s*(?:sale|conversion|apartment|door))/i],
    unless: [/\bconverted garage\b/i, /\bgarage (?:was )?converted\b/i, /\bgarage conversion\b/i],
  },
  single_story: {
    yes: [/\b(?:single|one)[- ](?:story|storey|level|floor)\b/i, /\ball on one (?:level|floor)\b/i],
    no: [/\b(?:two|three|four|2|3|4)[- ](?:story|storey|level)\b/i, /\bmulti[- ]?(?:story|storey|level)\b/i, /\bsecond[- ]story\b/i],
  },
  pool: {
    yes: [/\b(?:swimming |in[- ]ground |private )?pool\b(?!\s*(?:hall|table|room|league|house|service|cover|cue))/i],
    no: [/\bno pool\b/i],
    unless: [
      /\b(?:community|communal|shared|neighborhood|hoa|club(?:house)?|complex|building|resort|rooftop|city|public) pool\b/i,
      /\bpool (?:hall|table)\b/i,
      /\baccess to (?:the|a) pool\b/i,
    ],
  },
  home_office: {
    yes: [/\bhome office\b/i, /\b(?:private|dedicated|separate) office\b/i, /\boffice with (?:a )?door\b/i, /\boffice\/den\b/i, /\bden\/office\b/i],
    unless: [/\b(?:leasing|rental|management|front|sales|post|box|corporate) office\b/i, /\boffice (?:hours|building|space for)\b/i],
  },
  no_hoa: {
    yes: [/\bno hoa\b/i, /\bhoa[- ]free\b/i, /\bno (?:monthly )?(?:hoa|association) (?:dues|fees?)\b/i, /\bwithout an? hoa\b/i, /\bno homeowners?'? association\b/i],
    no: [/\bhoa\b[^$]{0,20}\$\s?\d/i, /\bhoa (?:dues|fees?|assessments?)\b/i, /\bhomeowners?'? association\b/i],
  },
  new_roof: {
    yes: [/\bnew roof\b/i, /\broof is new\b/i, /\bnew(?:ly)? (?:replaced|installed) roof\b/i, /\bbrand[- ]new roof\b/i],
    unless: [/\broof (?:needs|will need|is due|leaks?|repair)\b/i, /\bneeds? (?:a )?new roof\b/i, /\bnew roof (?:needed|required)\b/i],
  },
  dog_ok: {
    yes: [/\bdogs?(?: are)? (?:ok|okay|allowed|welcome|permitted|fine)\b/i, /\bdog[- ]friendly\b/i, /\bpets?(?: are)? (?:ok|okay|allowed|welcome|permitted)\b/i, /\bpet[- ]friendly\b/i],
    no: [/\bno (?:dogs?|pets?)\b/i, /\b(?:dogs?|pets?)(?: are)? not (?:allowed|permitted)\b/i, /\bcats? only\b/i],
    unless: [/\bbreed restrictions?\b/i, /\bweight (?:limit|restriction)/i, /\bunder \d+\s*(?:lbs?|pounds?)\b/i, /\bsmall (?:dogs?|pets?) only\b/i, /\bcase[- ]by[- ]case\b/i],
  },
  cat_ok: {
    yes: [/\bcats?(?: are)? (?:ok|okay|allowed|welcome|permitted|fine)\b/i, /\bcat[- ]friendly\b/i, /\bpets?(?: are)? (?:ok|okay|allowed|welcome|permitted)\b/i, /\bpet[- ]friendly\b/i],
    no: [/\bno (?:cats?|pets?)\b/i, /\b(?:cats?|pets?)(?: are)? not (?:allowed|permitted)\b/i, /\bdogs? only\b/i],
    // "small dogs only" restricts the size of a dog, and says nothing either way about a cat.
    unless: [/\bcase[- ]by[- ]case\b/i, /\bsmall (?:dogs?|pets?) only\b/i],
  },
  fireplace: {
    yes: [/\bfireplaces?\b/i, /\bwood[- ]burning stove\b/i],
    unless: [/\b(?:decorative|non[- ]?working|non[- ]functional|sealed|inoperable) (?:fireplace|only)\b/i, /\bfireplace (?:does not|doesn'?t) work\b/i],
  },
  hardwood_floors: {
    yes: [/\bhardwood (?:floor|floors|flooring)\b/i, /\bhardwoods\b/i, /\b(?:oak|maple|pine|wood) floors?\b/i, /\bwood flooring\b/i],
    unless: [/\b(?:wood[- ]look|wood[- ]style|laminate|engineered|vinyl|lvp|lvt|faux[- ]wood)\b/i],
  },
  no_carpet: {
    yes: [/\bno carpet(?:ing)?\b/i, /\bcarpet[- ]free\b/i, /\bzero carpet\b/i],
    no: [/\bcarpet(?:ed|ing)?\b/i],
  },
  primary_bed_main: {
    yes: [
      /\b(?:primary|master|owner'?s) (?:bedroom|suite|bed)(?: is)?(?: on the)? (?:main|first|ground) (?:floor|level)\b/i,
      /\b(?:primary|master) (?:bedroom|suite) down(?:stairs)?\b/i,
      /\b(?:main|first|ground)[- ](?:floor|level) (?:primary|master|owner'?s)\b/i,
      /\bdownstairs (?:primary|master)\b/i,
    ],
    no: [
      /\b(?:primary|master) (?:bedroom|suite)(?: is)? up(?:stairs)?\b/i,
      /\bupstairs (?:primary|master)\b/i,
      /\b(?:primary|master) (?:bedroom|suite) on the (?:second|2nd|upper) (?:floor|level)\b/i,
      /\ball (?:bedrooms|beds) (?:are )?upstairs\b/i,
    ],
  },
  rv_parking: {
    yes: [/\brv (?:gate|parking|pad|access|hookup)\b/i, /\b(?:parking|gate|room|space) for (?:an? )?rv\b/i, /\b(?:rv\/boat|boat\/rv) parking\b/i],
    no: [/\bno rvs?\b/i, /\brvs?(?: are)? not (?:allowed|permitted)\b/i],
  },
  no_broker_fee: {
    yes: [/\bno broker'?s? fee\b/i, /\bno (?:realtor|agent)'?s? fee\b/i, /\bbroker fee[- ]free\b/i, /\bno[- ]fee (?:listing|rental|apartment|unit)\b/i, /\bno fee\b(?!\s+(?:for|to|on|if))/i],
    no: [/\bbroker fee\b/i],
  },
};

const FACTS = Object.keys(RULES) as Fact[];
const TAG_SET = new Set<string>(TAGS);
const DESCRIPTION_ONLY = new Set<string>(DESCRIPTION_ONLY_FACTS);

function isTagFact(fact: Fact): fact is Tag {
  return TAG_SET.has(fact);
}

export function isDescriptionOnlyFact(fact: Fact): fact is DescriptionOnlyFact {
  return DESCRIPTION_ONLY.has(fact);
}

/**
 * Sentence and clause boundaries. A comma splits as a period does, because in
 * listing prose it separates the claims ("Fenced yard, no garage, pets ok"),
 * which is what keeps one claim's negation off the next one. A comma inside a
 * number does not split, and a colon does not, so "HOA: $250/mo" stays whole.
 */
const BOUNDARY = /[.;!?\n\r•|]+|,(?=\s)|\s[-–—]\s/g;

/** Words that end one claim and start another, so a negation before one cannot reach past it. */
const BREAK = /\b(?:and|or|but|plus|with|w\/|featuring|features?|includes?|including|however|though|although|while|also)\b/gi;

/** Words that turn the claim beside them into its opposite. */
const CUE = /\b(?:no|not|never|without|lacks?|lacking|none|nor|excludes?|minus|sans)\b/gi;

/**
 * A clause that names a feature and then takes it away ("detached casita is not
 * included"). The negation sits after the words it governs, where a cue scan
 * cannot see it and would read the feature as stated, so the whole clause reads
 * as nothing.
 */
const HEDGE = [/\bnot included\b/i, /\bnot (?:part of|conveyed|available)\b/i, /\bdoes not convey\b/i, /\bno longer\b/i, /\b(?:has been|have been|was|were|will be) removed\b/i];

interface Span {
  start: number;
  end: number;
}

function clauses(text: string): Span[] {
  const out: Span[] = [];
  let start = 0;
  for (const m of text.matchAll(BOUNDARY)) {
    out.push({ start, end: m.index });
    start = m.index + m[0].length;
  }
  out.push({ start, end: text.length });
  return out.filter((s) => text.slice(s.start, s.end).trim().length > 0);
}

/**
 * The widest hit among a rule's patterns, earliest first on a tie. Widest,
 * because two patterns that overlap are two readings of the same words
 * ("fully fenced", "fenced backyard") and the longer one quotes better.
 */
function widestMatch(patterns: RegExp[], text: string): Span | undefined {
  let best: Span | undefined;
  for (const re of patterns) {
    const m = re.exec(text);
    if (!m) continue;
    const span = { start: m.index, end: m.index + m[0].length };
    const width = span.end - span.start;
    const widest = best ? best.end - best.start : -1;
    if (width > widest || (width === widest && span.start < best!.start)) best = span;
  }
  return best;
}

/** Where the negation that governs `before`'s end starts, or undefined when nothing negates it. */
function negationAt(before: string): number | undefined {
  let from = 0;
  for (const m of before.matchAll(BREAK)) from = m.index + m[0].length;
  const tail = before.slice(from);
  let at: number | undefined;
  for (const m of tail.matchAll(CUE)) {
    const between = tail.slice(m.index + m[0].length).trim();
    const words = between ? between.split(/\s+/).length : 0;
    if (words <= CUE_WORDS) at = from + m.index;
  }
  return at;
}

/**
 * The quote for a fact: the whole clause, which is what shows the reading in
 * context and keeps a negation visible, or, where the clause runs long, only
 * the words that carry the fact, out to whole-word boundaries. Always an exact
 * substring of `text`.
 */
function quote(text: string, clause: Span, hit: Span): string {
  // A clause after a comma often opens with the conjunction that joined it
  // ("…, and no carpet anywhere"), which belongs to the sentence, not the quote.
  const whole = text
    .slice(clause.start, clause.end)
    .trim()
    .replace(/^(?:and|or|but|plus|also|&)\s+/i, "");
  if (whole.length <= EVIDENCE_MAX) return whole;
  let start = clause.start + hit.start;
  let end = clause.start + hit.end;
  while (start > clause.start && /\S/.test(text[start - 1]!)) start--;
  while (end < clause.end && /\S/.test(text[end]!)) end++;
  return text.slice(start, end).trim();
}

function read(fact: Fact, p: Patterns, text: string, clause: Span): DescriptionFact | undefined {
  const s = text.slice(clause.start, clause.end);
  if (p.unless?.some((re) => re.test(s)) || HEDGE.some((re) => re.test(s))) return undefined;
  const yes = widestMatch(p.yes, s);
  const no = widestMatch(p.no ?? [], s);
  // One clause that states the fact and its opposite in different words reads
  // as neither. Overlapping hits are the same words read twice ("no HOA dues"
  // is both "no HOA" and "HOA dues"), and there the stated fact wins.
  if (yes && no && (yes.end <= no.start || no.end <= yes.start)) return undefined;
  if (yes) {
    const cue = negationAt(s.slice(0, yes.start));
    return { fact, value: cue === undefined, evidence: quote(text, clause, { start: cue ?? yes.start, end: yes.end }) };
  }
  if (!no) return undefined;
  // "not two-story" says single story the long way round. Two negatives in one
  // clause are a sentence this reader should not be trusted with.
  if (negationAt(s.slice(0, no.start)) !== undefined) return undefined;
  return { fact, value: false, evidence: quote(text, clause, no) };
}

/**
 * Every fact the text states, in `RULES` order. A fact its own clauses disagree
 * about is left out, so the caller never has to resolve a contradiction.
 */
export function extractFacts(description: string): DescriptionFact[] {
  const found = new Map<Fact, DescriptionFact | "disagrees">();
  for (const clause of clauses(description)) {
    for (const fact of FACTS) {
      const f = read(fact, RULES[fact], description, clause);
      if (!f) continue;
      const prev = found.get(fact);
      if (prev === undefined) found.set(fact, f);
      else if (prev !== "disagrees" && prev.value !== f.value) found.set(fact, "disagrees");
    }
  }
  return FACTS.map((fact) => found.get(fact)).filter((f): f is DescriptionFact => f !== undefined && f !== "disagrees");
}

/**
 * What a free-text ask asks for, when the reader has a fact for it: the same
 * vocabulary read over the user's words instead of a listing's. Tags are left
 * out, because a tag has a `must_have` field of its own and `classifyRequest`
 * already points the user at it.
 */
export function askedFact(text: string): (DescriptionFact & { fact: DescriptionOnlyFact }) | undefined {
  return extractFacts(text).find((f): f is DescriptionFact & { fact: DescriptionOnlyFact } => isDescriptionOnlyFact(f.fact));
}

/** What a listing's own description states about one fact, if anything. */
export function statedFact(l: Listing, fact: Fact): DescriptionFact | undefined {
  return l.descriptionFacts?.find((f) => f.fact === fact);
}

/** Whether a checked tag's value was read out of the description rather than a structured field. */
function readFromDescription(c: Checked<boolean> | undefined): boolean {
  return c?.status === "ok" && c.source.startsWith(DESCRIPTION_SOURCE);
}

/** How a card credits a tag that the description filled, in place of "(listed)". */
export function descriptionNote(l: Listing, tag: Tag): string | undefined {
  if (!readFromDescription(l.tags[tag])) return undefined;
  const f = statedFact(l, tag);
  return f && `(${DESCRIPTION_SOURCE}: "${f.evidence}")`;
}

/**
 * One listing with its description read. Facts fill a tag the structured data
 * leaves open, and never one it answered: a feed that says "no garage" outranks
 * prose that sells one. The listing comes back untouched when it has no
 * description, which is every listing in every source homefit reads today.
 */
export function withDescriptionFacts(l: Listing): Listing {
  if (!l.description) return l;
  const facts = extractFacts(l.description);
  const tags = { ...l.tags };
  for (const f of facts) {
    if (!isTagFact(f.fact) || tags[f.fact]?.status === "ok") continue;
    tags[f.fact] = { status: "ok", value: f.value, source: `${DESCRIPTION_SOURCE}: "${f.evidence}"`, asOf: l.source.asOf };
  }
  return { ...l, tags, descriptionFacts: facts };
}
