/**
 * Classifies free-text asks that fit no schema field.
 *
 * Person-based asks (who lives nearby, how "safe" or "good" an area is) are
 * declined: steering by them is a Fair Housing Act risk, and crime data is
 * cut on purpose. Everything else is marked unsupported, so the user sees it
 * was heard and not silently dropped.
 */
import { TAG_LABELS, type Tag } from "../types.js";

/**
 * Offers only filters search_homes has (avoid_flood_zone, commute, must_have)
 * and claims none of them ran: the declined ask applies nothing in their place.
 */
export const DECLINE_COPY =
  "I don't filter on who lives nearby. I can check flood zone, drive time to a place you name, or features like a fenced yard. Want me to add any of those?";

const PEOPLE = "(?:neighbou?rhoods?|areas?|community|communities|people|families|folks|residents|neighbou?rs|crowd|population)";
const GROUPS =
  "(?:white|black|african[- ]american|hispanic|latino|latina|latinx|asian|indian|chinese|korean|mexican|arab|jewish|muslim|christian|catholic|hindu|mormon|immigrants?|ethnic)";

const DECLINE_PATTERNS: RegExp[] = [
  /\bsafe(st|r)?\b/,
  /\bsafety\b/,
  /\b(low|no|high)[- ]crime\b/,
  /\bcrime\b/,
  /\b(dangerous|sketchy|shady|rough|ghetto)\b/,
  /\b(good|nice|bad|better|decent|desirable|right) (neighbou?rhood|area|part of town|side of town|zip ?code)\b/,
  /\bfamily[- ]friendly\b/,
  /\b(lots of|full of|other|more|young) (families|kids|children)\b/,
  /\bfamilies like (ours|mine|us)\b/,
  /\b(no|without) (kids|children)\b/,
  /\badults?[- ]only\b/,
  /\bpeople like (us|me)\b/,
  /\bour kind\b/,
  new RegExp(`\\b${GROUPS} ${PEOPLE}\\b`),
  new RegExp(`\\b(mostly|predominantly|majority|lots of|few|no|many) ${GROUPS}\\b`),
  /\b(christian|jewish|muslim|catholic|hindu|religious|church[- ]going)\b/,
  /\b(young|single) professionals?\b/,
  /\b(diverse|diversity|not diverse|homogeneous)\b/,
  /\b(section 8|no vouchers?|housing vouchers?)\b/,
  /\benglish[- ]speaking\b/,
  /\b(gay|lgbtq?\+?)[- ]friendly\b/,
  /\bquiet neighbou?rs\b/,
  /\b(elderly|old people|retirees) (neighbou?rs|area|people)\b/,
];

const TAG_HINTS: [RegExp, Tag][] = [
  [/\bfenced\b|\bfence\b/, "fenced_yard"],
  [/\badu\b|guest house|casita|in-law|granny unit/, "adu"],
  [/washer|dryer|laundry/, "in_unit_laundry"],
  [/\bgarage\b/, "garage"],
  [/single[- ](story|storey|level)|one[- ]story|no stairs/, "single_story"],
  [/\bpool\b/, "pool"],
  [/home office|office|study|den\b/, "home_office"],
  [/\bhoa\b/, "no_hoa"],
  [/\broof\b/, "new_roof"],
];

export type RequestVerdict =
  | { kind: "declined"; note: string }
  | { kind: "unsupported"; note: string };

export function classifyRequest(text: string): RequestVerdict {
  const t = text.toLowerCase();
  if (DECLINE_PATTERNS.some((re) => re.test(t))) return { kind: "declined", note: DECLINE_COPY };
  const hint = TAG_HINTS.find(([re]) => re.test(t));
  if (hint) {
    return {
      kind: "unsupported",
      note: `Not read from free text. "${TAG_LABELS[hint[1]]}" is a checkable filter: ask for it directly.`,
    };
  }
  return {
    kind: "unsupported",
    note: "The listing data has no field for this, so it was not checked. The rest of the search still ran.",
  };
}
