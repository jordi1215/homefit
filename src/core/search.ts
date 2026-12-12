import { askedFact, descriptionNote, DESCRIPTION_SOURCE, statedFact } from "../data/extract.js";
import { findAnchor, haversineKm, NEIGHBORHOODS, type Anchor } from "../data/places.js";
import { dataInfo, dataNote, defaultSource, type ListingSource } from "../data/source.js";
import {
  DESCRIPTION_FACT_LABELS,
  notStatedWatch,
  SQFT_NOT_STATED,
  TAG_LABELS,
  TAG_SHORT,
  TAGS,
  YEAR_BUILT_NOT_STATED,
  type DescriptionOnlyFact,
  type Listing,
  type Tag,
} from "../types.js";
import { estimateMonthly } from "./monthly.js";
import { resolvePlace } from "./place.js";
import { classifyRequest } from "./requests.js";
import { knownSearchInput, unknownSearchKeys, type Criterion, type HomeCard, type MatchChip, type NearMiss, type SearchInput, type SearchOutput } from "./schemas.js";

export const DEFAULT_LIMIT = 6;
export const STALE_DAYS = 14;
// Calibrated against typical drive times between real city pairs (see test/unit/commute.test.ts):
// roads run about 1.3x the straight line, the first few km are surface streets, the rest is freeway.
const ROAD_FACTOR = 1.3;
const START_MIN = 3;
const LOCAL_KM = 5;
const LOCAL_KMH = 30;
const FREEWAY_KMH = 85;

const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
const priceLabel = (l: { mode: string; price: number }) => (l.mode === "rent" ? `${usd(l.price)}/mo` : usd(l.price));

/** Drive minutes from straight-line distance. Marked as an estimate everywhere it shows. */
export function commuteMinutes(l: { lat: number; lng: number }, a: Anchor): number {
  const km = haversineKm(l.lat, l.lng, a.lat, a.lng) * ROAD_FACTOR;
  const local = Math.min(km, LOCAL_KM);
  return Math.round(START_MIN + (local / LOCAL_KMH) * 60 + ((km - local) / FREEWAY_KMH) * 60);
}

export function isStale(l: Listing, asOf: string): boolean {
  const ageDays = (Date.parse(asOf) - Date.parse(l.lastSeenDate)) / 86_400_000;
  return ageDays > STALE_DAYS;
}

export function monthlyFor(l: Listing): { total: number; parts: Record<string, number> } {
  if (l.mode === "rent") return { total: l.price, parts: { rent: l.price } };
  const m = estimateMonthly({ price: l.price, state: l.state, hoa_monthly: l.hoaMonthly });
  return { total: Math.round(m.total), parts: Object.fromEntries(Object.entries(m.parts).filter(([, v]) => v > 0)) };
}

export function floodLabel(l: Listing): string | undefined {
  if (l.flood.status !== "ok") return undefined;
  const { zone, high_risk } = l.flood.value;
  return `Zone ${zone}, ${high_risk ? "high risk" : "minimal risk"}`;
}

type TagState = "yes" | "no" | "unknown";
export function tagState(l: Listing, tag: Tag): TagState {
  const c = l.tags[tag];
  if (!c || c.status !== "ok") return "unknown";
  return c.value ? "yes" : "no";
}

interface Filter {
  field: string;
  label: string;
  test: (l: Listing) => boolean;
  /** For a home that fails: what it misses, with numbers, and how far off it is (0 = just, 1 = a whole step). */
  miss: (l: Listing) => { label: string; off: number };
  /** The search without this filter. */
  drop: (input: SearchInput) => SearchInput;
  /** For a confirmed-only tag filter: its test once must_have_strict is dropped (a "no" fails, unstated passes). */
  loose?: (l: Listing) => boolean;
}

/** The filter that stands for must_have_strict, so relaxation can offer to drop it. */
const STRICT = "must_have_strict";

/** Whether a home passes every filter but those in `skip`. Skipping STRICT puts tag filters back on their loose test. */
function passes(filters: Filter[], l: Listing, skip: Filter[] = []): boolean {
  const loose = skip.some((f) => f.field === STRICT);
  return filters.every((f) => skip.includes(f) || (loose && f.loose ? f.loose(l) : f.test(l)));
}

/** Remove a key, or one entry of an array key (dropping the key when it empties). */
function without<K extends keyof SearchInput>(input: SearchInput, key: K, keep?: (v: never) => boolean): SearchInput {
  const out = { ...input };
  const v = input[key];
  if (keep && Array.isArray(v)) {
    const rest = (v as never[]).filter(keep);
    if (rest.length) (out as Record<string, unknown>)[key] = rest;
    else delete out[key];
  } else delete out[key];
  return out;
}

/** "$1.18M", "$80K", "$950": short money for a near-miss line. */
function missUsd(n: number): string {
  if (n >= 1_000_000) return `$${String(Math.round(n / 10_000) / 100)}M`;
  if (n >= 10_000) return `$${Math.round(n / 1000)}K`;
  return usd(n);
}

interface Plan {
  filters: Filter[];
  criteria: Criterion[];
  /** Tags that must hold (from must_have and pets), with their criterion field; unknown stays in unless must_have_strict. */
  required: { tag: Tag; field: string }[];
  anchors: { anchor: Anchor; max: number; field: string }[];
  /** Free-text asks answered out of listing description text: the fact each one asks for, and the value it asks for. */
  asked: { field: string; ask: string; label: string; fact: DescriptionOnlyFact; value: boolean }[];
}

/** What a near miss says when the listing confirms it lacks a must-have. */
const NO_TAG: Record<Tag, string> = {
  fenced_yard: "Listing says no fenced yard",
  adu: "Listing says no ADU",
  in_unit_laundry: "Listing says no in-unit laundry",
  garage: "Listing says no garage",
  single_story: "Listing says not single story",
  pool: "Listing says no pool",
  home_office: "Listing says no home office",
  no_hoa: "Has an HOA",
  new_roof: "Listing says no new roof",
  dog_ok: "Listing says no dogs",
  cat_ok: "Listing says no cats",
};

/** A receipt line for an argument search_homes has no field for, so it is never dropped silently. */
function unknownKey(key: string, value: unknown): Criterion {
  const k = key.toLowerCase().replace(/[^a-z]/g, "");
  const tag = k.length >= 3 ? (Object.keys(TAG_LABELS) as Tag[]).find((t) => t.replace(/_/g, "").includes(k) || k.includes(t.replace(/_/g, ""))) : undefined;
  const hint =
    tag ? ` For "${TAG_LABELS[tag]}", use must_have or nice_to_have: ["${tag}"].`
    : value !== null && typeof value === "object" && !Array.isArray(value) ? " Put criteria at the top level of the call, not nested."
    : "";
  return {
    field: `unknown:${key}`,
    ask: key,
    kind: "unsupported",
    status: "unsupported",
    note: `"${key}" is not a search_homes field, so it was not applied.${hint}`,
  };
}

function petTag(p: "dog" | "cat"): Tag {
  return p === "dog" ? "dog_ok" : "cat_ok";
}

/**
 * The plan for one search: the filters to run, the receipt, and what each home
 * is checked against. `describes` says whether the listings being searched carry
 * description text, which is what decides whether a free-text ask can be read
 * out of one or comes back as not checked. `stated` holds the features at least
 * one of those listings states either way: a feature none of them states can't
 * be filtered or ranked on, so its receipt line says not checked, not applied.
 */
function plan(
  input: SearchInput,
  place: { label: string; status: "applied" | "approximated"; note?: string },
  describes = false,
  stated: ReadonlySet<Tag> = new Set(TAGS),
): Plan {
  const filters: Filter[] = [];
  const criteria: Criterion[] = [];
  const required: Plan["required"] = [];
  const anchors: Plan["anchors"] = [];
  const asked: Plan["asked"] = [];
  const rent = input.mode === "rent";
  const strict = input.must_have_strict === true;

  criteria.push({ field: "mode", ask: rent ? "For rent" : "For sale", kind: "hard", status: "applied" });
  criteria.push({ field: "place", ask: place.label, kind: "hard", status: place.status, note: place.note });

  if (input.max_price !== undefined) {
    const cap = input.max_price;
    const ask = rent ? `Rent up to ${usd(cap)}/mo` : `Price up to ${usd(cap)}`;
    filters.push({
      field: "max_price",
      label: ask,
      test: (l) => l.price <= cap,
      miss: (l) =>
        rent
          ? { label: `${usd(l.price)}/mo, ${usd(l.price - cap)} over`, off: (l.price - cap) / cap / 0.1 }
          : { label: `${missUsd(l.price)}, ${missUsd(l.price - cap)} over`, off: (l.price - cap) / cap / 0.1 },
      drop: (i) => without(i, "max_price"),
    });
    criteria.push({ field: "max_price", ask, kind: "hard", status: "applied" });
  }

  if (input.max_monthly_cost !== undefined) {
    const cap = input.max_monthly_cost;
    const ask = `Monthly cost up to ${usd(cap)}`;
    filters.push({
      field: "max_monthly_cost",
      label: ask,
      test: (l) => monthlyFor(l).total <= cap,
      miss: (l) => {
        const m = monthlyFor(l).total;
        return { label: `${rent ? "" : "~"}${usd(m)}/mo, ${usd(m - cap)} over`, off: (m - cap) / cap / 0.1 };
      },
      drop: (i) => without(i, "max_monthly_cost"),
    });
    criteria.push(
      rent
        ? { field: "max_monthly_cost", ask, kind: "hard", status: "applied", note: "For rentals this is the rent. Utilities and fees are not in the data." }
        : {
            field: "max_monthly_cost",
            ask,
            kind: "hard",
            status: "approximated",
            note: "Estimated payment at 20% down plus typical tax, insurance and listed HOA.",
          },
    );
  }

  if (input.beds_min !== undefined) {
    const min = input.beds_min;
    const ask = min === 0 ? "Studio or more" : `${min}+ beds`;
    filters.push({
      field: "beds_min",
      label: ask,
      test: (l) => l.beds >= min,
      miss: (l) => ({ label: `${l.beds === 0 ? "Studio" : `${l.beds} bd`} (you asked ${min}+)`, off: min - l.beds }),
      drop: (i) => without(i, "beds_min"),
    });
    criteria.push({ field: "beds_min", ask, kind: "hard", status: "applied" });
  }

  if (input.baths_min !== undefined) {
    const min = input.baths_min;
    const ask = `${min}+ baths`;
    filters.push({
      field: "baths_min",
      label: ask,
      test: (l) => l.baths >= min,
      miss: (l) => ({ label: `${l.baths} ba (you asked ${min}+)`, off: (min - l.baths) * 2 }),
      drop: (i) => without(i, "baths_min"),
    });
    criteria.push({ field: "baths_min", ask, kind: "hard", status: "applied" });
  }

  if (input.sqft_min !== undefined) {
    const min = input.sqft_min;
    const ask = `${min.toLocaleString("en-US")}+ sq ft`;
    filters.push({
      field: "sqft_min",
      label: ask,
      test: (l) => l.sqft === undefined || l.sqft >= min,
      miss: (l) => ({ label: `${(l.sqft ?? 0).toLocaleString("en-US")} sq ft (you asked ${min.toLocaleString("en-US")}+)`, off: (min - (l.sqft ?? 0)) / min / 0.1 }),
      drop: (i) => without(i, "sqft_min"),
    });
    criteria.push({ field: "sqft_min", ask, kind: "hard", status: "applied", note: "Homes that don't list square footage stay in, marked not stated." });
  }

  if (input.year_built_min !== undefined) {
    const min = input.year_built_min;
    const ask = `Built ${min} or later`;
    filters.push({
      field: "year_built_min",
      label: ask,
      test: (l) => l.yearBuilt === undefined || l.yearBuilt >= min,
      // Only a home that failed the test gets here, so it has a year. A decade off is a whole step.
      miss: (l) => ({ label: `Built ${l.yearBuilt!} (you asked ${min} or later)`, off: (min - l.yearBuilt!) / 10 }),
      drop: (i) => without(i, "year_built_min"),
    });
    criteria.push({ field: "year_built_min", ask, kind: "hard", status: "applied", note: "Homes that don't list a year built stay in, marked not stated." });
  }

  if (input.days_on_market_min !== undefined) {
    const min = input.days_on_market_min;
    const ask = `Listed ${min}+ days`;
    filters.push({
      field: "days_on_market_min",
      label: ask,
      test: (l) => l.daysOnMarket >= min,
      miss: (l) => ({ label: `Listed ${l.daysOnMarket} days (you asked ${min}+)`, off: (min - l.daysOnMarket) / min / 0.1 }),
      drop: (i) => without(i, "days_on_market_min"),
    });
    criteria.push({
      field: "days_on_market_min",
      ask,
      kind: "hard",
      status: "applied",
      note: `Days on the market, not freshness: a listing not seen in ${STALE_DAYS}+ days is still hidden as stale.`,
    });
  }

  if (input.property_types?.length) {
    const types = input.property_types;
    const ask = types.map((t) => t[0]!.toUpperCase() + t.slice(1)).join(" or ");
    filters.push({
      field: "property_types",
      label: ask,
      test: (l) => types.includes(l.propertyType),
      miss: (l) => ({ label: `${l.propertyType[0]!.toUpperCase() + l.propertyType.slice(1)} (you asked ${ask.toLowerCase()})`, off: 1 }),
      drop: (i) => without(i, "property_types"),
    });
    criteria.push({ field: "property_types", ask, kind: "hard", status: "applied" });
  }

  const requireTag = (field: string, tag: Tag, ask: string, drop: Filter["drop"]) => {
    if (tag === "no_hoa" && rent) {
      criteria.push({ field, ask, kind: "hard", status: "unverified", note: "Rentals don't carry HOA dues in this data, so this was not checked." });
      return;
    }
    required.push({ tag, field });
    if (!stated.has(tag)) {
      // No listing here says either way, so there is nothing to filter on: every home stays in, marked not stated.
      criteria.push({ field, ask, kind: "hard", status: "unverified", note: `None of these listings say, so this was not checked. Each home shows it as not stated, to ask about.` });
      return;
    }
    const loose = (l: Listing) => tagState(l, tag) !== "no";
    filters.push({
      field,
      label: ask,
      test: strict ? (l) => tagState(l, tag) === "yes" : loose,
      loose: strict ? loose : undefined,
      miss: (l) => ({ label: tagState(l, tag) === "no" ? NO_TAG[tag] : notStatedWatch(tag), off: 1 }),
      drop,
    });
    criteria.push(
      strict
        ? { field, ask: `${ask} (confirmed only)`, kind: "hard", status: "applied", note: "Confirmed only: homes that don't say are left out." }
        : { field, ask, kind: "hard", status: "applied", note: "Homes that don't say stay in, marked not stated." },
    );
  };

  const tagsAt = filters.length;
  const mustHave = new Set(input.must_have ?? []);
  for (const tag of mustHave) {
    // Dropping "Dogs allowed" drops the same ask made as a pet rule too, or relaxing it would change nothing.
    const drop = (i: SearchInput) => {
      const out = without(i, "must_have", (t: Tag) => t !== tag);
      return tag === "dog_ok" || tag === "cat_ok" ? without(out, "pets", (p: "dog" | "cat") => petTag(p) !== tag) : out;
    };
    requireTag(`must_have:${tag}`, tag, TAG_LABELS[tag], drop);
  }

  for (const pet of new Set(input.pets ?? [])) {
    // "Allows dogs" often arrives twice, as must_have dog_ok and as pets: ["dog"]. It is one ask: one receipt line, one chip.
    if (mustHave.has(petTag(pet))) continue;
    const ask = pet === "dog" ? "Dog allowed" : "Cat allowed";
    if (rent) requireTag(`pets:${pet}`, petTag(pet), ask, (i) => without(i, "pets", (p: string) => p !== pet));
    else
      criteria.push({
        field: `pets:${pet}`,
        ask,
        kind: "hard",
        status: "unverified",
        note: "Owners set their own pet rules. HOA pet rules are not in the data.",
      });
  }

  if (strict) {
    if (required.some((r) => stated.has(r.tag))) {
      // Never fails on its own: dropping it puts the tag filters back on their loose test. It goes
      // before them so that on a tie relaxation offers it, which keeps the must-haves.
      filters.splice(tagsAt, 0, { field: STRICT, label: "Confirmed only", test: () => true, miss: () => ({ label: "", off: 0 }), drop: (i) => without(i, STRICT) });
    } else {
      criteria.push({
        field: STRICT,
        ask: "Confirmed only",
        kind: "hard",
        status: "unverified",
        note: required.length ? "None of these listings state the features asked for, so there was nothing to confirm." : "No must-have or rental pet rule to confirm, so this changed nothing.",
      });
    }
  }

  for (const tag of input.nice_to_have ?? []) {
    criteria.push(
      stated.has(tag)
        ? { field: `nice_to_have:${tag}`, ask: TAG_LABELS[tag], kind: "soft", status: "applied", note: "Ranks homes that have it higher." }
        : { field: `nice_to_have:${tag}`, ask: TAG_LABELS[tag], kind: "soft", status: "unverified", note: `None of these listings say, so it changed no ranking. Each home shows it as not stated, to ask about.` },
    );
  }

  for (const c of input.commute ?? []) {
    const anchor = findAnchor(c.to);
    const ask = `${c.max_minutes} min or less to ${anchor?.name ?? c.to}`;
    if (!anchor) {
      criteria.push({
        field: `commute:${c.to}`,
        ask,
        kind: "hard",
        status: "unverified",
        note: `I don't know where "${c.to}" is, so commute was not checked. Known places include Stanford, SFO, UT Austin and Downtown Austin.`,
      });
      continue;
    }
    anchors.push({ anchor, max: c.max_minutes, field: `commute:${c.to}` });
    const where = anchor.short ?? anchor.name;
    filters.push({
      field: `commute:${c.to}`,
      label: ask,
      test: (l) => commuteMinutes(l, anchor) <= c.max_minutes,
      miss: (l) => {
        const min = commuteMinutes(l, anchor);
        return { label: `~${min} min to ${where} (limit ${c.max_minutes})`, off: (min - c.max_minutes) / c.max_minutes / 0.1 };
      },
      drop: (i) => without(i, "commute", (x: { to: string; max_minutes: number }) => x.to !== c.to || x.max_minutes !== c.max_minutes),
    });
    criteria.push({
      field: `commute:${c.to}`,
      ask,
      kind: "hard",
      status: "approximated",
      note: "Drive time estimated from distance. Not a routing check, no traffic.",
    });
  }

  if (input.avoid_flood_zone) {
    const ask = "Outside high-risk flood zones";
    filters.push({
      field: "avoid_flood_zone",
      label: ask,
      test: (l) => !(l.flood.status === "ok" && l.flood.value.high_risk),
      miss: (l) => ({ label: `Flood zone ${l.flood.status === "ok" ? l.flood.value.zone : ""}, high risk`, off: 1 }),
      drop: (i) => without(i, "avoid_flood_zone"),
    });
    criteria.push({
      field: "avoid_flood_zone",
      ask,
      kind: "hard",
      status: "applied",
      note: "Zones come from the demo flood table, not a live FEMA check.",
    });
  }

  if (input.exclude_ids?.length) {
    const ids = new Set(input.exclude_ids);
    filters.push({
      field: "exclude_ids",
      label: "Not shown before",
      test: (l) => !ids.has(l.id),
      miss: () => ({ label: "Already shown", off: 1 }),
      drop: (i) => without(i, "exclude_ids"),
    });
    criteria.push({ field: "exclude_ids", ask: `Skipping ${ids.size} home${ids.size === 1 ? "" : "s"} already shown`, kind: "hard", status: "applied" });
  }

  for (const text of input.other_requests ?? []) {
    const field = `other_requests:${text}`;
    const v = classifyRequest(text);
    // A fair-housing decline is never read from a description, whatever words it uses.
    const want = v.kind === "declined" || !describes ? undefined : askedFact(text);
    if (want) {
      asked.push({ field, ask: text, label: DESCRIPTION_FACT_LABELS[want.fact], fact: want.fact, value: want.value });
      criteria.push({
        field,
        ask: text,
        kind: "soft",
        status: "approximated",
        note: "Read from the listing description where one states it, not from a structured field: it ranks homes rather than filtering them, and a listing that doesn't mention it may still have it.",
      });
      continue;
    }
    criteria.push({ field, ask: text, kind: v.kind, status: v.kind, note: v.note });
  }

  for (const key of unknownSearchKeys(input)) criteria.push(unknownKey(key, (input as Record<string, unknown>)[key]));

  return { filters, criteria, required, anchors, asked };
}

function score(l: Listing, input: SearchInput, p: Plan): number {
  let s = 0;
  for (const tag of input.nice_to_have ?? []) {
    const st = tagState(l, tag);
    s += st === "yes" ? 3 : st === "no" ? -1 : 0;
  }
  for (const { tag } of p.required) s += tagState(l, tag) === "yes" ? 1 : -2;
  // Prose the user asked about, worth less than a nice-to-have tag: a tag is a
  // field a source confirmed, this is a sentence someone wrote to sell a home.
  for (const a of p.asked) if (statedFact(l, a.fact)?.value === a.value) s += 1;
  if (input.max_price) s += 2 * (1 - l.price / input.max_price);
  for (const { anchor, max } of p.anchors) s -= commuteMinutes(l, anchor) / max;
  if (l.flood.status === "ok" && l.flood.value.high_risk) s -= 1;
  if (l.daysOnMarket <= 14) s += 0.5;
  if (l.priceCheck) s -= 3;
  return s;
}

function rank(list: Listing[], input: SearchInput, p: Plan): Listing[] {
  const sort = input.sort ?? "fit";
  const tie = (a: Listing, b: Listing) => a.price - b.price || a.id.localeCompare(b.id);
  if (sort === "price") return [...list].sort(tie);
  if (sort === "newest") return [...list].sort((a, b) => a.daysOnMarket - b.daysOnMarket || tie(a, b));
  const scored = new Map(list.map((l) => [l.id, score(l, input, p)]));
  return [...list].sort((a, b) => scored.get(b.id)! - scored.get(a.id)! || tie(a, b));
}

export const MAX_CHIPS = 4;
export const CHIP_MAX_LEN = 20;

/** "$2,950", "$850k", "$1.25M": short enough for a chip. */
function shortUsd(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2).replace(/\.?0+$/, "")}M`;
  if (n >= 100_000) return `$${Math.round(n / 1000)}k`;
  return usd(n);
}

/**
 * Up to 4 "why it matched" chips for one home, from the criteria it was
 * filtered on. Order: price vs cap, beds, must-haves (not stated first, so a
 * gap is never the chip that gets cut), commute, what the description answered,
 * then the rest. A card with fewer than 2 gets plain facts so it never shows an
 * empty row.
 */
function matchChips(l: Listing, input: SearchInput, p: Plan, omit: ReadonlySet<string> = new Set()): MatchChip[] {
  const chips: MatchChip[] = [];
  const met = (field: string, label: string) => chips.push({ field, label, status: "met" });
  const rent = l.mode === "rent";
  const monthly = monthlyFor(l).total;

  if (input.max_price !== undefined) met("max_price", `${shortUsd(l.price)} ≤ ${shortUsd(input.max_price)}`);
  else if (input.max_monthly_cost !== undefined) {
    met("max_monthly_cost", `${rent ? "" : "~"}${shortUsd(monthly)}/mo ≤ ${shortUsd(input.max_monthly_cost)}`);
  }

  if (input.beds_min !== undefined) met("beds_min", l.beds === 0 ? "Studio" : `${l.beds} bd`);

  const tags = p.required.map((r) => ({ ...r, state: tagState(l, r.tag) }));
  for (const r of tags.filter((t) => t.state !== "yes")) chips.push({ field: r.field, label: `${TAG_SHORT[r.tag]}: not stated`, status: "not_stated" });
  for (const r of tags.filter((t) => t.state === "yes")) met(r.field, TAG_LABELS[r.tag]);

  for (const { anchor, field } of p.anchors) {
    const min = commuteMinutes(l, anchor);
    const named = `~${min} min to ${anchor.short ?? anchor.name}`;
    met(field, named.length <= CHIP_MAX_LEN ? named : `~${min} min drive`);
  }

  for (const a of p.asked) if (statedFact(l, a.fact)?.value === a.value) met(a.field, a.label);

  if (input.max_price !== undefined && input.max_monthly_cost !== undefined && !rent) {
    met("max_monthly_cost", `~${shortUsd(monthly)}/mo ≤ ${shortUsd(input.max_monthly_cost)}`);
  }
  if (input.baths_min !== undefined) met("baths_min", `${l.baths} ba`);
  if (input.sqft_min !== undefined) {
    if (l.sqft === undefined) chips.push({ field: "sqft_min", label: "sq ft: not stated", status: "not_stated" });
    else met("sqft_min", `${l.sqft.toLocaleString("en-US")} sq ft`);
  }
  if (input.year_built_min !== undefined) {
    if (l.yearBuilt === undefined) chips.push({ field: "year_built_min", label: "built: not stated", status: "not_stated" });
    else met("year_built_min", `Built ${l.yearBuilt}`);
  }
  if (input.days_on_market_min !== undefined) met("days_on_market_min", `Listed ${l.daysOnMarket} days`);
  if (input.property_types?.length) met("property_types", l.propertyType[0]!.toUpperCase() + l.propertyType.slice(1));
  if (input.avoid_flood_zone) {
    if (l.flood.status === "ok") met("avoid_flood_zone", `Flood: ${l.flood.value.zone}`);
    else chips.push({ field: "avoid_flood_zone", label: "flood: not stated", status: "not_stated" });
  }
  for (const tag of input.nice_to_have ?? []) if (tagState(l, tag) === "yes") met(`nice_to_have:${tag}`, TAG_LABELS[tag]);

  const clamp = (c: MatchChip): MatchChip =>
    c.label.length <= CHIP_MAX_LEN ? c : { ...c, label: c.label.slice(0, CHIP_MAX_LEN - 1).trimEnd() + "…" };
  const out = chips
    .filter((c) => !omit.has(c.field))
    .slice(0, MAX_CHIPS)
    .map(clamp);
  const facts: MatchChip[] = [
    { field: "fact", label: l.beds === 0 ? "Studio" : `${l.beds} bd`, status: "fact" },
    { field: "fact", label: `${l.baths} ba`, status: "fact" },
  ];
  for (const f of facts) if (out.length < 2 && !out.some((c) => c.label === f.label)) out.push(f);
  return out;
}

/**
 * The result card's why-matched chips for a home checked against a search
 * outside that search (compare_homes). A home can fail a filter here, for
 * example one picked from an older search: its chip is left out, so no chip
 * claims a match, and the filter's label comes back in `misses`.
 */
export function matchAgainst(l: Listing, input: SearchInput): { matched: MatchChip[]; misses: string[] } {
  const p = plan(input, { label: input.place, status: "applied" }, l.description !== undefined);
  const failed = p.filters.filter((f) => f.field !== "exclude_ids" && !f.test(l));
  return { matched: matchChips(l, input, p, new Set(failed.map((f) => f.field))), misses: failed.map((f) => f.label) };
}

function card(l: Listing, input: SearchInput, p: Plan): HomeCard {
  const why: string[] = [];
  const watch: string[] = [];

  for (const { tag } of p.required) {
    const st = tagState(l, tag);
    if (st === "yes") why.push(`${TAG_LABELS[tag]} ${descriptionNote(l, tag) ?? "(listed)"}`);
    else watch.push(notStatedWatch(tag));
  }
  for (const a of p.asked) {
    const f = statedFact(l, a.fact);
    if (!f) continue;
    if (f.value === a.value) why.push(`${a.label} (${DESCRIPTION_SOURCE}: "${f.evidence}")`);
    else watch.push(`"${a.ask}": the listing description says "${f.evidence}"`);
  }
  for (const tag of input.nice_to_have ?? []) {
    const st = tagState(l, tag);
    if (st === "yes") why.push(`${TAG_LABELS[tag]} (nice-to-have)`);
    else if (st === "no") watch.push(`No ${TAG_LABELS[tag].toLowerCase()}`);
  }

  const commute_min = p.anchors.map(({ anchor }) => commuteMinutes(l, anchor));
  p.anchors.forEach(({ anchor }, i) => why.push(`About ${commute_min[i]} min drive to ${anchor.name} (estimate)`));

  if (input.max_price && l.price < input.max_price) {
    why.push(`${usd(input.max_price - l.price)} under your ${l.mode === "rent" ? "rent" : "price"} cap`);
  }

  const monthly = monthlyFor(l);
  if (l.mode === "buy" && input.max_monthly_cost) why.push(`About ${usd(monthly.total)}/mo all-in (estimate)`);

  if (l.flood.status === "ok") {
    const { zone, high_risk } = l.flood.value;
    if (high_risk) watch.unshift(`Flood zone ${zone}, high risk: flood insurance likely required (demo flood table)`);
    else if (input.avoid_flood_zone) why.push(`Flood zone ${zone}, minimal risk (demo flood table, not a FEMA check)`);
  }

  if (l.priceCheck) watch.unshift(l.priceCheck);
  if (l.sizeCheck) watch.push(l.sizeCheck);
  if (input.sqft_min !== undefined && l.sqft === undefined) watch.push(SQFT_NOT_STATED);
  if (input.year_built_min !== undefined && l.yearBuilt === undefined) watch.push(YEAR_BUILT_NOT_STATED);
  if (l.mode === "buy" && (l.hoaMonthly ?? 0) >= 250) watch.push(`HOA ${usd(l.hoaMonthly!)}/mo`);
  if (l.daysOnMarket > 60) watch.push(`On the market ${l.daysOnMarket} days: ask why`);
  if (l.daysOnMarket <= 7) why.push(`New: listed ${l.daysOnMarket} day${l.daysOnMarket === 1 ? "" : "s"} ago`);

  if (why.length === 0) why.push(`${l.beds === 0 ? "Studio" : `${l.beds} bd`} ${l.propertyType} in ${l.neighborhood}`);

  return {
    id: l.id,
    address: l.address,
    neighborhood: l.neighborhood,
    city: l.city,
    mode: l.mode,
    propertyType: l.propertyType,
    price: l.price,
    beds: l.beds,
    baths: l.baths,
    sqft: l.sqft,
    yearBuilt: l.yearBuilt,
    lat: l.lat,
    lng: l.lng,
    daysOnMarket: l.daysOnMarket,
    lastSeenDate: l.lastSeenDate,
    why_match: why,
    matched: matchChips(l, input, p),
    watch_out: watch,
    monthly,
    flood: floodLabel(l),
    commute_min: commute_min.length ? commute_min : undefined,
  };
}

export type SearchResult = { ok: true; output: SearchOutput } | { ok: false; message: string };

/** How far a nearby-area suggestion may be from the searched place, straight line. */
export const NEARBY_KM = 15;
export const MAX_NEAR_MISSES = 3;
/** A home failing more criteria than this is not close enough to offer. */
const MAX_MISSES = 2;

export function searchHomes(input: SearchInput, source: ListingSource = defaultSource): SearchResult {
  const place = resolvePlace(input.place, source.all());
  if (!place.ok) return { ok: false, message: place.message };

  const echo = knownSearchInput(input);
  const pool = source.all().filter((l) => l.mode === input.mode && place.test(l));
  // A free-text ask is only read out of a description where the listings have
  // one. On data that carries no text, every such ask stays not checked.
  const stated = new Set(TAGS.filter((t) => pool.some((l) => tagState(l, t) !== "unknown")));
  const p = plan(input, place, pool.some((l) => l.description !== undefined), stated);
  const fresh = pool.filter((l) => !isStale(l, source.asOf));
  const passesAll = (l: Listing, skip: Filter[] = []) => passes(p.filters, l, skip);

  const matches = fresh.filter((l) => passesAll(l));
  const hidden_stale = pool.filter((l) => isStale(l, source.asOf) && passesAll(l)).length;

  let relaxation: SearchOutput["relaxation"];
  let nearby: SearchOutput["nearby"];
  let near_misses: SearchOutput["near_misses"] = [];
  let single_changes: SearchOutput["single_changes"];
  if (matches.length < 3) {
    const gain = (skip: Filter[]) => fresh.filter((l) => passesAll(l, skip)).length - matches.length;
    const droppable = p.filters.filter((f) => f.field !== "exclude_ids");
    relaxation = relax(droppable, gain, echo);
    near_misses = nearMisses(p, fresh, input).map(({ l, failed }) => ({
      ...card(l, input, p),
      matched: matchChips(l, input, p, new Set(failed.map((f) => f.field))),
      misses: failed.map((f): NearMiss => ({ field: f.field, label: f.miss(l).label })),
    }));
    const area = nearbyArea(place, p, source, input, matches.length, echo);
    nearby = area?.nearby;
    single_changes = {
      drops: droppable.map((f) => ({ drop: f.label, field: f.field, adds: gain([f]) })),
      wider_area_adds: area?.widerAdds,
    };
  }

  const limit = Math.min(input.limit ?? DEFAULT_LIMIT, 10);
  const homes = rank(matches, input, p)
    .slice(0, limit)
    .map((l) => card(l, input, p));

  return {
    ok: true,
    output: {
      view: "results",
      place_label: place.label,
      criteria: p.criteria,
      homes,
      total_matches: matches.length,
      hidden_stale,
      relaxation,
      nearby,
      near_misses,
      single_changes,
      commute_anchors: p.anchors.map(({ anchor }) => ({ name: anchor.name, short: anchor.short ?? anchor.name, lat: anchor.lat, lng: anchor.lng })),
      data: dataInfo(source),
      echo,
    },
  };
}

/**
 * The drop that adds the most matches: one criterion if any single drop adds a
 * home, else the best pair. Ties keep the receipt's order. With must_have_strict
 * on, dropping strict comes first whenever it adds a home: it keeps every
 * must-have and only lets in homes that don't say.
 */
function relax(droppable: Filter[], gain: (skip: Filter[]) => number, echo: SearchInput): SearchOutput["relaxation"] {
  let best: { drops: Filter[]; adds: number } | undefined;
  const consider = (drops: Filter[]) => {
    const adds = gain(drops);
    if (adds > 0 && (!best || adds > best.adds)) best = { drops, adds };
  };
  const strict = droppable.find((f) => f.field === STRICT);
  if (strict) consider([strict]);
  if (!best) for (const f of droppable) consider([f]);
  if (!best) droppable.forEach((f, i) => droppable.slice(i + 1).forEach((g) => consider([f, g])));
  if (!best) return undefined;
  const [first, second] = best.drops;
  return {
    drop: first!.label,
    field: first!.field,
    also: second && { drop: second.label, field: second.field },
    adds: best.adds,
    args: best.drops.reduce((args, f) => f.drop(args), echo),
  };
}

/**
 * Homes that fail at most two criteria, fewest misses first, then the smallest
 * total shortfall. They are never matches: the caller keeps them out of `homes`.
 */
function nearMisses(p: Plan, fresh: Listing[], input: SearchInput): { l: Listing; failed: Filter[] }[] {
  const shown = p.filters.find((f) => f.field === "exclude_ids");
  const droppable = p.filters.filter((f) => f !== shown);
  if (!droppable.length) return [];
  return fresh
    .filter((l) => !shown || shown.test(l))
    .map((l) => {
      const failed = droppable.filter((f) => !f.test(l));
      return { l, failed, off: failed.reduce((s, f) => s + f.miss(l).off, 0) };
    })
    .filter((x) => x.failed.length > 0 && x.failed.length <= MAX_MISSES)
    .sort((a, b) => a.failed.length - b.failed.length || a.off - b.off || a.l.price - b.l.price || a.l.id.localeCompare(b.l.id))
    .slice(0, MAX_NEAR_MISSES);
}

/**
 * `nearby`: the nearest covered area, within NEARBY_KM of the searched place,
 * where the same search has more matches than here. `widerAdds`: matches in all
 * those areas together. Undefined when the place has no center.
 */
function nearbyArea(
  place: { center?: { lat: number; lng: number }; test: (l: Listing) => boolean },
  p: Plan,
  source: ListingSource,
  input: SearchInput,
  matched: number,
  echo: SearchInput,
): { nearby: SearchOutput["nearby"]; widerAdds: number } | undefined {
  const c = place.center;
  if (!c) return undefined;
  const all = source.all().filter((l) => l.mode === input.mode && !isStale(l, source.asOf));
  const areas = NEIGHBORHOODS.map((h) => ({ h, km: haversineKm(c.lat, c.lng, h.lat, h.lng) }))
    .filter(({ km }) => km <= NEARBY_KM)
    .sort((a, b) => a.km - b.km);
  let nearby: SearchOutput["nearby"];
  let widerAdds = 0;
  for (const { h } of areas) {
    const there = resolvePlace(h.name);
    if (!there.ok) continue;
    const inArea = source.all().filter((l) => l.neighborhood === h.name);
    // Skip areas the search already covers, such as a neighborhood inside a searched city.
    if (inArea.some((l) => place.test(l))) continue;
    const count = all.filter((l) => there.test(l) && !place.test(l) && p.filters.every((f) => f.test(l))).length;
    widerAdds += count;
    if (!nearby && count > matched) nearby = { place: h.name, label: there.label, matches: count, args: { ...echo, place: h.name } };
  }
  return { nearby, widerAdds };
}

/** The text a non-widget host (or the model) reads. Short, and no repeat of every card. */
export function searchSummary(o: SearchOutput): string {
  const by = (s: Criterion["status"]) => o.criteria.filter((c) => c.status === s).map((c) => c.ask);
  const lines = [
    `${o.total_matches} match${o.total_matches === 1 ? "" : "es"} in ${o.place_label} (${dataNote(o.data)}). Showing ${o.homes.length}.`,
  ];
  const applied = by("applied");
  const approx = by("approximated");
  const unverified = by("unverified");
  const unsupported = o.criteria.filter((c) => c.status === "unsupported" && !c.field.startsWith("unknown:")).map((c) => c.ask);
  const unknown = o.criteria.filter((c) => c.field.startsWith("unknown:")).map((c) => c.ask);
  const declined = by("declined");
  if (applied.length) lines.push(`Applied: ${applied.join("; ")}.`);
  if (approx.length) lines.push(`Approximated: ${approx.join("; ")}.`);
  if (unverified.length) lines.push(`Not checked: ${unverified.join("; ")}.`);
  if (unsupported.length) lines.push(`No data for: ${unsupported.join("; ")}.`);
  if (unknown.length) lines.push(`Ignored, not search_homes fields: ${unknown.join("; ")}.`);
  if (declined.length) lines.push(`Declined: ${declined.join("; ")}. ${o.criteria.find((c) => c.status === "declined")?.note ?? ""}`);
  if (o.hidden_stale) lines.push(`Hid ${o.hidden_stale} listing${o.hidden_stale === 1 ? "" : "s"} not seen in ${STALE_DAYS}+ days.`);
  if (o.single_changes) {
    const { drops, wider_area_adds } = o.single_changes;
    const each = drops.map((d) => `${d.field === STRICT ? "allowing homes that don't say" : `dropping "${d.drop}"`} adds ${d.adds}`);
    if (wider_area_adds !== undefined) each.push(`searching covered areas within ${NEARBY_KM} km too adds ${wider_area_adds}`);
    lines.push(`One change at a time: ${each.join("; ")}.`);
  }
  if (o.relaxation) {
    const r = o.relaxation;
    if (r.also) lines.push(`Dropping any one filter adds no homes. Dropping "${r.drop}" and "${r.also.drop}" together would add ${r.adds}.`);
    else lines.push(`${r.field === STRICT ? "Allowing homes that don't say" : `Dropping "${r.drop}"`} would add ${r.adds}.`);
  }
  if (o.nearby) lines.push(`${o.nearby.label} has ${o.nearby.matches} that fit${o.nearby.matches === 1 ? "s" : ""} the same search.`);
  o.homes.forEach((h, i) => {
    const watch = h.watch_out[0] ? ` Watch: ${h.watch_out[0]}.` : "";
    lines.push(`${i + 1}. [${h.id}] ${h.address}, ${h.neighborhood}: ${priceLabel(h)}, ${h.beds} bd/${h.baths} ba. ${h.why_match[0]}.${watch}`);
  });
  if (o.near_misses.length) {
    lines.push("Not matches, closest:");
    for (const h of o.near_misses) {
      lines.push(`- [${h.id}] ${h.address}, ${h.neighborhood}: ${priceLabel(h)}, ${h.beds} bd/${h.baths} ba. Misses: ${h.misses.map((m) => m.label).join("; ")}.`);
    }
  }
  return lines.join("\n");
}
