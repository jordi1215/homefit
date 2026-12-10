import { findAnchor, haversineKm, type Anchor } from "../data/places.js";
import { defaultSource, type ListingSource } from "../data/source.js";
import { notStatedWatch, SQFT_NOT_STATED, TAG_LABELS, TAG_SHORT, type Listing, type Tag } from "../types.js";
import { estimateMonthly } from "./monthly.js";
import { resolvePlace } from "./place.js";
import { classifyRequest } from "./requests.js";
import type { Criterion, HomeCard, MatchChip, SearchInput, SearchOutput } from "./schemas.js";

export const DEFAULT_LIMIT = 6;
export const STALE_DAYS = 14;
const ROAD_FACTOR = 1.35;
const AVG_KMH = 35;
const START_MIN = 4;

export const DEMO_LABEL = "Demo data, not for sale";

const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
const priceLabel = (l: { mode: string; price: number }) => (l.mode === "rent" ? `${usd(l.price)}/mo` : usd(l.price));

/** Drive minutes from straight-line distance. Marked as an estimate everywhere it shows. */
export function commuteMinutes(l: { lat: number; lng: number }, a: Anchor): number {
  const km = haversineKm(l.lat, l.lng, a.lat, a.lng) * ROAD_FACTOR;
  return Math.round(START_MIN + (km / AVG_KMH) * 60);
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
}

interface Plan {
  filters: Filter[];
  criteria: Criterion[];
  /** Tags that must hold (from must_have and pets), with their criterion field; unknown stays in. */
  required: { tag: Tag; field: string }[];
  anchors: { anchor: Anchor; max: number; field: string }[];
}

function petTag(p: "dog" | "cat"): Tag {
  return p === "dog" ? "dog_ok" : "cat_ok";
}

function plan(input: SearchInput, place: { label: string; status: "applied" | "approximated"; note?: string }): Plan {
  const filters: Filter[] = [];
  const criteria: Criterion[] = [];
  const required: Plan["required"] = [];
  const anchors: Plan["anchors"] = [];
  const rent = input.mode === "rent";

  criteria.push({ field: "mode", ask: rent ? "For rent" : "For sale", kind: "hard", status: "applied" });
  criteria.push({ field: "place", ask: place.label, kind: "hard", status: place.status, note: place.note });

  if (input.max_price !== undefined) {
    const cap = input.max_price;
    const ask = rent ? `Rent up to ${usd(cap)}/mo` : `Price up to ${usd(cap)}`;
    filters.push({ field: "max_price", label: ask, test: (l) => l.price <= cap });
    criteria.push({ field: "max_price", ask, kind: "hard", status: "applied" });
  }

  if (input.max_monthly_cost !== undefined) {
    const cap = input.max_monthly_cost;
    const ask = `Monthly cost up to ${usd(cap)}`;
    filters.push({ field: "max_monthly_cost", label: ask, test: (l) => monthlyFor(l).total <= cap });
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
    filters.push({ field: "beds_min", label: ask, test: (l) => l.beds >= min });
    criteria.push({ field: "beds_min", ask, kind: "hard", status: "applied" });
  }

  if (input.baths_min !== undefined) {
    const min = input.baths_min;
    const ask = `${min}+ baths`;
    filters.push({ field: "baths_min", label: ask, test: (l) => l.baths >= min });
    criteria.push({ field: "baths_min", ask, kind: "hard", status: "applied" });
  }

  if (input.sqft_min !== undefined) {
    const min = input.sqft_min;
    const ask = `${min.toLocaleString("en-US")}+ sq ft`;
    filters.push({ field: "sqft_min", label: ask, test: (l) => l.sqft === undefined || l.sqft >= min });
    criteria.push({ field: "sqft_min", ask, kind: "hard", status: "applied", note: "Homes that don't list square footage stay in, marked not stated." });
  }

  if (input.property_types?.length) {
    const types = input.property_types;
    const ask = types.map((t) => t[0]!.toUpperCase() + t.slice(1)).join(" or ");
    filters.push({ field: "property_types", label: ask, test: (l) => types.includes(l.propertyType) });
    criteria.push({ field: "property_types", ask, kind: "hard", status: "applied" });
  }

  const requireTag = (field: string, tag: Tag, ask: string) => {
    if (tag === "no_hoa" && rent) {
      criteria.push({ field, ask, kind: "hard", status: "unverified", note: "Rentals don't carry HOA dues in this data, so this was not checked." });
      return;
    }
    required.push({ tag, field });
    filters.push({ field, label: ask, test: (l) => tagState(l, tag) !== "no" });
    criteria.push({ field, ask, kind: "hard", status: "applied", note: "Homes that don't say stay in, marked not stated." });
  };

  for (const tag of input.must_have ?? []) requireTag(`must_have:${tag}`, tag, TAG_LABELS[tag]);

  for (const pet of input.pets ?? []) {
    const ask = pet === "dog" ? "Dog allowed" : "Cat allowed";
    if (rent) requireTag(`pets:${pet}`, petTag(pet), ask);
    else
      criteria.push({
        field: `pets:${pet}`,
        ask,
        kind: "hard",
        status: "unverified",
        note: "Owners set their own pet rules. HOA pet rules are not in the data.",
      });
  }

  for (const tag of input.nice_to_have ?? []) {
    criteria.push({ field: `nice_to_have:${tag}`, ask: TAG_LABELS[tag], kind: "soft", status: "applied", note: "Ranks homes that have it higher." });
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
    filters.push({ field: `commute:${c.to}`, label: ask, test: (l) => commuteMinutes(l, anchor) <= c.max_minutes });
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
    filters.push({ field: "avoid_flood_zone", label: ask, test: (l) => !(l.flood.status === "ok" && l.flood.value.high_risk) });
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
    filters.push({ field: "exclude_ids", label: "Not shown before", test: (l) => !ids.has(l.id) });
    criteria.push({ field: "exclude_ids", ask: `Skipping ${ids.size} home${ids.size === 1 ? "" : "s"} already shown`, kind: "hard", status: "applied" });
  }

  for (const text of input.other_requests ?? []) {
    const v = classifyRequest(text);
    criteria.push({ field: `other_requests:${text}`, ask: text, kind: v.kind, status: v.kind, note: v.note });
  }

  return { filters, criteria, required, anchors };
}

function score(l: Listing, input: SearchInput, p: Plan): number {
  let s = 0;
  for (const tag of input.nice_to_have ?? []) {
    const st = tagState(l, tag);
    s += st === "yes" ? 3 : st === "no" ? -1 : 0;
  }
  for (const { tag } of p.required) s += tagState(l, tag) === "yes" ? 1 : -2;
  if (input.max_price) s += 2 * (1 - l.price / input.max_price);
  for (const { anchor, max } of p.anchors) s -= commuteMinutes(l, anchor) / max;
  if (l.flood.status === "ok" && l.flood.value.high_risk) s -= 1;
  if (l.daysOnMarket <= 14) s += 0.5;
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
 * gap is never the chip that gets cut), commute, then the rest. A card with
 * fewer than 2 gets plain facts so it never shows an empty row.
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

  if (input.max_price !== undefined && input.max_monthly_cost !== undefined && !rent) {
    met("max_monthly_cost", `~${shortUsd(monthly)}/mo ≤ ${shortUsd(input.max_monthly_cost)}`);
  }
  if (input.baths_min !== undefined) met("baths_min", `${l.baths} ba`);
  if (input.sqft_min !== undefined) {
    if (l.sqft === undefined) chips.push({ field: "sqft_min", label: "sq ft: not stated", status: "not_stated" });
    else met("sqft_min", `${l.sqft.toLocaleString("en-US")} sq ft`);
  }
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
  const p = plan(input, { label: input.place, status: "applied" });
  const failed = p.filters.filter((f) => f.field !== "exclude_ids" && !f.test(l));
  return { matched: matchChips(l, input, p, new Set(failed.map((f) => f.field))), misses: failed.map((f) => f.label) };
}

function card(l: Listing, input: SearchInput, p: Plan): HomeCard {
  const why: string[] = [];
  const watch: string[] = [];

  for (const { tag } of p.required) {
    const st = tagState(l, tag);
    if (st === "yes") why.push(`${TAG_LABELS[tag]} (listed)`);
    else watch.push(notStatedWatch(tag));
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

  if (input.sqft_min !== undefined && l.sqft === undefined) watch.push(SQFT_NOT_STATED);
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

export function searchHomes(input: SearchInput, source: ListingSource = defaultSource): SearchResult {
  const place = resolvePlace(input.place);
  if (!place.ok) return { ok: false, message: place.message };

  const p = plan(input, place);
  const pool = source.all().filter((l) => l.mode === input.mode && place.test(l));
  const fresh = pool.filter((l) => !isStale(l, source.asOf));
  const passesAll = (l: Listing, skip?: Filter) => p.filters.every((f) => f === skip || f.test(l));

  const matches = fresh.filter((l) => passesAll(l));
  const hidden_stale = pool.filter((l) => isStale(l, source.asOf) && passesAll(l)).length;

  let relaxation: SearchOutput["relaxation"];
  if (matches.length < 3) {
    let best: { f: Filter; adds: number } | undefined;
    for (const f of p.filters) {
      if (f.field === "exclude_ids") continue;
      const adds = fresh.filter((l) => passesAll(l, f)).length - matches.length;
      if (adds > 0 && (!best || adds > best.adds)) best = { f, adds };
    }
    if (best) relaxation = { drop: best.f.label, field: best.f.field, adds: best.adds };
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
      data: { kind: source.kind, asOf: source.asOf, label: source.kind === "demo" ? DEMO_LABEL : "Listing data" },
      echo: input,
    },
  };
}

/** The text a non-widget host (or the model) reads. Short, and no repeat of every card. */
export function searchSummary(o: SearchOutput): string {
  const by = (s: Criterion["status"]) => o.criteria.filter((c) => c.status === s).map((c) => c.ask);
  const lines = [
    `${o.total_matches} match${o.total_matches === 1 ? "" : "es"} in ${o.place_label}${o.data.kind === "demo" ? " (DEMO DATA: synthetic listings, not real homes)" : ""}. Showing ${o.homes.length}.`,
  ];
  const applied = by("applied");
  const approx = by("approximated");
  const unverified = by("unverified");
  const unsupported = by("unsupported");
  const declined = by("declined");
  if (applied.length) lines.push(`Applied: ${applied.join("; ")}.`);
  if (approx.length) lines.push(`Approximated: ${approx.join("; ")}.`);
  if (unverified.length) lines.push(`Not checked: ${unverified.join("; ")}.`);
  if (unsupported.length) lines.push(`No data for: ${unsupported.join("; ")}.`);
  if (declined.length) lines.push(`Declined: ${declined.join("; ")}. ${o.criteria.find((c) => c.status === "declined")?.note ?? ""}`);
  if (o.hidden_stale) lines.push(`Hid ${o.hidden_stale} listing${o.hidden_stale === 1 ? "" : "s"} not seen in ${STALE_DAYS}+ days.`);
  if (o.relaxation) lines.push(`Dropping "${o.relaxation.drop}" would add ${o.relaxation.adds}.`);
  o.homes.forEach((h, i) => {
    const watch = h.watch_out[0] ? ` Watch: ${h.watch_out[0]}.` : "";
    lines.push(`${i + 1}. [${h.id}] ${h.address}, ${h.neighborhood}: ${priceLabel(h)}, ${h.beds} bd/${h.baths} ba. ${h.why_match[0]}.${watch}`);
  });
  return lines.join("\n");
}
