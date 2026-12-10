import * as z from "zod";
import { PROPERTY_TYPES, TAGS } from "../types.js";

export const tagSchema = z.enum(TAGS);
export const propertyTypeSchema = z.enum(PROPERTY_TYPES);

export const searchInputShape = {
  mode: z.enum(["rent", "buy"]).describe("rent or buy. Ask the user if they did not say."),
  place: z
    .string()
    .min(1)
    .describe(
      'Where to search: a city, neighborhood, ZIP, or "near <landmark>". Examples: "Austin, TX", "Zilker", "78704", "near Caltrain Menlo Park". Covered: Austin TX and the SF Peninsula.',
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
  property_types: z.array(propertyTypeSchema).optional(),
  must_have: z
    .array(tagSchema)
    .optional()
    .describe("Hard requirements. Homes that confirm 'no' are excluded; homes that do not say stay in, marked 'not stated'."),
  nice_to_have: z.array(tagSchema).optional().describe("Soft wishes. They change the ranking only."),
  pets: z.array(z.enum(["dog", "cat"])).optional().describe("Pets the renter has. Rentals that confirm no pets are excluded."),
  commute: z
    .array(z.object({ to: z.string().min(1), max_minutes: z.number().int().positive() }))
    .max(2)
    .optional()
    .describe("Up to 2 drive-time limits to named places, e.g. Stanford, UT Austin, SFO. Estimated from distance."),
  avoid_flood_zone: z.boolean().optional().describe("Exclude homes in a high-risk flood zone (A/AE)."),
  other_requests: z
    .array(z.string())
    .optional()
    .describe(
      "Anything the user asked for that fits no field above, in their words. Each comes back marked unsupported or declined, so the user sees it was heard. Do not drop requests.",
    ),
  sort: z.enum(["fit", "price", "newest"]).optional(),
  limit: z.number().int().min(1).max(10).optional().describe("Default 6, max 10."),
  exclude_ids: z.array(z.string()).optional().describe("Home ids already shown, for 'show me others'."),
};
export const searchInputSchema = z.object(searchInputShape);
export type SearchInput = z.infer<typeof searchInputSchema>;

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

export const dataInfoSchema = z.object({ kind: z.enum(["demo", "rentcast"]), asOf: z.string(), label: z.string() });

export const searchOutputShape = {
  view: z.literal("results"),
  place_label: z.string(),
  criteria: z.array(criterionSchema),
  homes: z.array(homeCardSchema),
  total_matches: z.number(),
  hidden_stale: z.number(),
  relaxation: z.object({ drop: z.string(), field: z.string(), adds: z.number() }).optional(),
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
  ids: z.array(z.string()).min(2).max(4).describe("2 to 4 home ids from search_homes."),
  commute_to: z.string().optional().describe("Optional place to compare drive times to, e.g. Stanford."),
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
