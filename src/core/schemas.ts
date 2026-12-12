import * as z from "zod";
import { PROPERTY_TYPES, TAGS } from "../types.js";

/**
 * Caps on the free text a tool argument may carry. Every one of these strings
 * is echoed back to the model in an error message, a receipt line or the result
 * text, so an unbounded one is an unbounded reply. Real places and asks are far
 * shorter, and the published JSON Schema carries the limits, so the model sees
 * them before it calls.
 */
export const PLACE_MAX = 120;
export const ASK_MAX = 200;
export const ASKS_MAX = 12;

/** A home id as search_homes issues it, e.g. atx-rent-004. */
export const idSchema = z.string().min(1).max(64);

export const tagSchema = z.enum(TAGS);
export const propertyTypeSchema = z.enum(PROPERTY_TYPES);

export const searchInputShape = {
  mode: z.enum(["rent", "buy"]).describe("rent or buy. Ask the user if they did not say."),
  place: z
    .string()
    .min(1)
    .max(PLACE_MAX)
    .describe(
      'Where to search: a city, neighborhood, ZIP, or "near <landmark>". Examples: "Austin, TX", "Zilker", "78704", "near Caltrain Menlo Park". Covered: Austin TX, the SF Peninsula, and with real data the South Bay around Cupertino.',
    ),
  max_price: z.number().positive().optional().describe("Monthly rent cap (rent) or list price cap (buy), USD."),
  max_monthly_cost: z
    .number()
    .positive()
    .optional()
    .describe("Buy only: cap on the estimated monthly payment, tax, insurance and HOA. For rent it acts as a rent cap."),
  beds_min: z.number().int().min(0).optional(),
  baths_min: z.number().min(0).optional(),
  sqft_min: z.number().int().positive().optional(),
  year_built_min: z
    .number()
    .int()
    .positive()
    .optional()
    .describe(
      'Built in or after this year: 2000 for "built after 2000", 1990 for "nothing older than the 90s". Use it for "newer construction" or "no old houses" too, with a year you pick. Homes that do not list a year stay in, marked not stated.',
    ),
  days_on_market_min: z
    .number()
    .int()
    .positive()
    .optional()
    .describe(
      'Only homes listed at least this many days, e.g. 60 for "sitting 60+ days", "stale listings", "homes I could negotiate on": time on the market is a negotiation signal. A minimum only; for the freshest listings use sort: "newest" instead.',
    ),
  property_types: z.array(propertyTypeSchema).optional(),
  must_have: z
    .array(tagSchema)
    .optional()
    .describe("Hard requirements. Homes that confirm 'no' are excluded; homes that do not say stay in, marked 'not stated', unless must_have_strict is true."),
  must_have_strict: z
    .boolean()
    .optional()
    .describe("Default false. When true, homes whose listing doesn't state a must_have or pets feature are excluded too: only homes that confirm it."),
  nice_to_have: z.array(tagSchema).optional().describe("Soft wishes. They change the ranking only."),
  pets: z.array(z.enum(["dog", "cat"])).optional().describe("Pets the renter has. Rentals that confirm no pets are excluded."),
  commute: z
    .array(z.object({ to: z.string().min(1).max(PLACE_MAX), max_minutes: z.number().int().positive() }))
    .max(2)
    .optional()
    .describe("Up to 2 drive-time limits to named places, e.g. Stanford, UT Austin, SFO. Estimated from distance."),
  avoid_flood_zone: z.boolean().optional().describe("Exclude homes in a high-risk flood zone (A/AE)."),
  other_requests: z
    .array(z.string().min(1).max(ASK_MAX))
    .max(ASKS_MAX)
    .optional()
    .describe(
      "Anything the user asked for that fits no field above, in their words. Each comes back marked unsupported or declined, so the user sees it was heard. Do not drop requests.",
    ),
  sort: z.enum(["fit", "price", "newest"]).optional(),
  limit: z.number().int().min(1).max(10).optional().describe("Default 6, max 10."),
  exclude_ids: z.array(idSchema).max(60).optional().describe("Home ids already shown, for 'show me others'."),
};
export const searchInputSchema = z.object(searchInputShape);
export type SearchInput = z.infer<typeof searchInputSchema>;
/**
 * What search_homes parses its arguments with. Unknown keys pass through so the
 * search can report them in the receipt as unsupported; nothing is dropped silently.
 */
export const searchToolInputSchema = searchInputSchema.passthrough();

/** Top-level argument keys search_homes has no field for, in the order given. */
export function unknownSearchKeys(args: object): string[] {
  return Object.keys(args).filter((k) => !Object.hasOwn(searchInputShape, k));
}

/** Only the known search fields, so an echo or a suggested re-run carries no unknown keys. */
export function knownSearchInput(args: SearchInput): SearchInput {
  return Object.fromEntries(Object.entries(args).filter(([k]) => Object.hasOwn(searchInputShape, k))) as SearchInput;
}

export const criterionSchema = z.object({
  field: z.string(),
  ask: z.string(),
  kind: z.enum(["hard", "soft", "declined", "unsupported"]),
  status: z.enum(["applied", "approximated", "unverified", "declined", "unsupported"]),
  note: z.string().optional(),
});
export type Criterion = z.infer<typeof criterionSchema>;

export const monthlySchema = z.object({ total: z.number(), parts: z.record(z.string(), z.number()) });

export const matchChipSchema = z.object({
  field: z.string().describe('The criterion field this chip reports on, as in `criteria`, or "fact" for a plain listing fact.'),
  label: z.string().max(20).describe('Short text, e.g. "3 bd", "$2,950 ≤ $3,000", "yard: not stated".'),
  status: z
    .enum(["met", "not_stated", "fact"])
    .describe("met: the home meets this criterion. not_stated: the listing doesn't say. fact: context, not a criterion."),
});
export type MatchChip = z.infer<typeof matchChipSchema>;

export const homeCardSchema = z.object({
  id: z.string(),
  address: z.string(),
  neighborhood: z.string(),
  city: z.string(),
  mode: z.enum(["rent", "buy"]),
  propertyType: propertyTypeSchema,
  price: z.number(),
  beds: z.number(),
  baths: z.number(),
  sqft: z.number().optional(),
  yearBuilt: z.number().optional().describe("Year built, when the listing gives it."),
  lat: z.number(),
  lng: z.number(),
  daysOnMarket: z.number(),
  lastSeenDate: z.string(),
  why_match: z.array(z.string()),
  matched: z
    .array(matchChipSchema)
    .max(4)
    .describe("Why this home matched, most informative first: up to 4 chips from the applied criteria. Empty outside search results."),
  watch_out: z.array(z.string()),
  monthly: monthlySchema.optional(),
  flood: z.string().optional(),
  commute_min: z.array(z.number()).optional(),
});
export type HomeCard = z.infer<typeof homeCardSchema>;

export const nearMissSchema = z.object({
  field: z.string().describe("The criterion field this home fails, as in `criteria`."),
  label: z.string().describe('By how much, e.g. "2 bd (you asked 3+)", "$1.18M, $80K over", "~28 min to Stanford (limit 25)".'),
});
export type NearMiss = z.infer<typeof nearMissSchema>;

export const dataInfoSchema = z.object({ kind: z.enum(["demo", "rentcast"]), asOf: z.string(), label: z.string() });

export const commuteAnchorSchema = z.object({
  name: z.string().describe('The place a commute limit points to, as the gazetteer names it, e.g. "Stanford University".'),
  short: z.string().describe('The same place, short enough for a map pin, e.g. "Stanford".'),
  lat: z.number(),
  lng: z.number(),
});
export type CommuteAnchor = z.infer<typeof commuteAnchorSchema>;

export const searchOutputShape = {
  view: z.literal("results"),
  place_label: z.string(),
  criteria: z.array(criterionSchema),
  homes: z.array(homeCardSchema),
  total_matches: z.number(),
  hidden_stale: z.number(),
  relaxation: z
    .object({
      drop: z.string().describe("The criterion to drop, as its receipt line says it."),
      field: z.string(),
      also: z.object({ drop: z.string(), field: z.string() }).optional().describe("A second criterion to drop with it, when no single drop adds a home."),
      adds: z.number().describe("Matches this adds."),
      args: searchInputSchema.describe("The search with the criteria dropped, ready to re-run."),
    })
    .optional()
    .describe("Only when fewer than 3 match: the drop (one criterion, else a pair) that adds the most homes."),
  nearby: z
    .object({
      place: z.string().describe("The nearby covered area, as a place argument."),
      label: z.string(),
      matches: z.number().describe("Homes there that pass every criterion."),
      args: searchInputSchema.describe("The same search in that area, ready to re-run."),
    })
    .optional()
    .describe("Only when fewer than 3 match: the nearest covered area where the same search has more matches."),
  near_misses: z
    .array(homeCardSchema.extend({ misses: z.array(nearMissSchema).min(1) }))
    .max(3)
    .describe("Only when fewer than 3 match: up to 3 homes that fail the fewest criteria, closest first. NOT matches: not in `homes` or `total_matches`."),
  single_changes: z
    .object({
      drops: z
        .array(z.object({ drop: z.string(), field: z.string(), adds: z.number() }))
        .describe("Each criterion dropped on its own, in receipt order, and the matches that alone adds. 0 means that drop alone adds nothing."),
      wider_area_adds: z
        .number()
        .optional()
        .describe("Matches added by also searching the covered areas nearby, every criterion kept. 0 means widening the area alone adds nothing."),
    })
    .optional()
    .describe("Only when fewer than 3 match: what each single change adds, so a suggestion never keeps the filters that block every home."),
  commute_anchors: z
    .array(commuteAnchorSchema)
    .describe("Where each checked commute limit points, so the map can place it beside the homes. Empty when the search has no commute limit, or none that resolved."),
  data: dataInfoSchema,
  echo: searchInputSchema,
};
export const searchOutputSchema = z.object(searchOutputShape);
export type SearchOutput = z.infer<typeof searchOutputSchema>;

export const checkSchema = z.object({
  label: z.string(),
  value: z.string(),
  status: z.enum(["ok", "unverified", "not_in_listing"]),
  source: z.string().optional(),
  asOf: z.string().optional(),
});

export const detailOutputShape = {
  view: z.literal("detail"),
  home: homeCardSchema.extend({
    state: z.string(),
    zip: z.string(),
    yearBuilt: z.number().optional(),
    hoaMonthly: z.number().optional(),
  }),
  monthly: z.object({
    total: z.number(),
    parts: z.record(z.string(), z.number()),
    assumptions: z.array(z.string()),
  }),
  checks: z.array(checkSchema),
  source: z.object({ name: z.string(), kind: z.enum(["demo", "rentcast"]), url: z.string().optional(), asOf: z.string() }),
  data: dataInfoSchema,
};
export const detailOutputSchema = z.object(detailOutputShape);
export type DetailOutput = z.infer<typeof detailOutputSchema>;

export const verdictSchema = z.object({
  label: z.string().describe('One line, e.g. "Best for lowest monthly cost: $2,450/mo". No two homes in a comparison share one.'),
  basis: z
    .string()
    .describe('What the verdict rests on: "monthly", "commute:<place>", "space", "beds", "sqft", "baths", "tag:<tag>", "flood", "fresh", or "none" when the home leads on nothing.'),
});
export type Verdict = z.infer<typeof verdictSchema>;

export const compareInputShape = {
  ids: z.array(idSchema).min(2).max(4).describe("2 to 4 home ids from search_homes."),
  commute_to: z.string().min(1).max(PLACE_MAX).optional().describe("Optional place to compare drive times to, e.g. Stanford."),
  criteria: searchInputSchema
    .optional()
    .describe("Optional: the search criteria, i.e. `echo` from the search_homes result the homes came from. Adds why-matched chips per home and drive times for its commute limits."),
};

export const compareOutputShape = {
  view: z.literal("compare"),
  homes: z.array(
    z.object({
      id: z.string(),
      address: z.string(),
      neighborhood: z.string(),
      city: z.string(),
      mode: z.enum(["rent", "buy"]),
      propertyType: propertyTypeSchema,
      price: z.number(),
      beds: z.number(),
      baths: z.number(),
      sqft: z.number().optional(),
      monthly: monthlySchema.describe("Estimated monthly cost: the rent, or principal and interest, tax, insurance and HOA at 20% down."),
      commute: z.array(z.object({ to: z.string(), minutes: z.number() })).describe("Estimated drive minutes to commute_to and each commute criterion."),
      features: z.array(z.string()).describe("Features the listing confirms, e.g. Garage."),
      matched: z.array(matchChipSchema).max(4).describe("The same why-matched chips as the result card. Empty without criteria."),
      misses: z.array(z.string()).describe("Criteria this home fails. Empty without criteria."),
      verdict: verdictSchema,
      give_up: z.array(z.string()),
    }),
  ),
  rows: z.array(z.object({ label: z.string(), values: z.array(z.string()), best: z.array(z.number()) })),
  commute_to: z.string().optional(),
  commute_note: z.string().optional().describe("Set when commute_to named a place this server cannot place, so the comparison has no drive-time row."),
  with_criteria: z.boolean().describe("True when the homes were checked against search criteria."),
  data: dataInfoSchema,
};
export const compareOutputSchema = z.object(compareOutputShape);
export type CompareOutput = z.infer<typeof compareOutputSchema>;

export const monthlyInputShape = {
  price: z.number().positive().describe("List price, USD."),
  down_pct: z.number().min(0).max(100).optional().describe("Down payment percent. Default 20."),
  rate_pct: z.number().min(0).max(25).optional().describe("30-year fixed rate percent. Default is a dated assumption."),
  state: z.string().length(2).optional().describe("Two-letter state for tax and insurance rates, e.g. TX, CA."),
  hoa_monthly: z.number().min(0).optional(),
};
export const monthlyOutputShape = {
  total: z.number(),
  parts: z.object({
    principal_interest: z.number(),
    property_tax: z.number(),
    insurance: z.number(),
    pmi: z.number(),
    hoa: z.number(),
  }),
  loan_amount: z.number(),
  assumptions: z.array(z.string()),
};
