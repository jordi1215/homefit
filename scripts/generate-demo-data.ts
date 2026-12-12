/**
 * Builds data/demo-listings.json: 123 synthetic listings in Austin and
 * the SF Peninsula. Fixed seed, so the output is the same on every run.
 *
 *   npm run data:generate
 *
 * The listings are made up. Neighborhood centers, street names and price
 * levels follow the real markets; addresses, prices and features do not
 * describe real homes. Flood zones come from a small demo table, not FEMA.
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { METROS, NEIGHBORHOODS, type Neighborhood } from "../src/data/places.js";
import type { Checked, Listing, Mode, PropertyType, Tag } from "../src/types.js";

export const AS_OF = "2026-12-09";
const SEED = 20261209;
const SOURCE_NAME = "HomeFit demo dataset";
const FLOOD_SOURCE = "Demo flood table (not a FEMA check)";

function mulberry32(seed: number) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = mulberry32(SEED);
const between = (lo: number, hi: number) => lo + rand() * (hi - lo);
const int = (lo: number, hi: number) => Math.floor(between(lo, hi + 1));
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)]!;
const chance = (p: number) => rand() < p;
const roundTo = (x: number, step: number) => Math.round(x / step) * step;

function daysBefore(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

function weighted<T>(pairs: [T, number][]): T {
  const total = pairs.reduce((s, [, w]) => s + w, 0);
  let r = rand() * total;
  for (const [v, w] of pairs) {
    r -= w;
    if (r <= 0) return v;
  }
  return pairs[pairs.length - 1]![0];
}

const NOMINAL_SQFT = [520, 720, 1020, 1580, 2200, 2900];

function propertyTypeFor(mode: Mode, hood: Neighborhood): PropertyType {
  if (hood.name === "Downtown Austin") return mode === "rent" ? "apartment" : "condo";
  if (mode === "rent")
    return weighted<PropertyType>([["apartment", 5], ["condo", 1.5], ["townhouse", 1.5], ["house", 2.5]]);
  return weighted<PropertyType>([["house", 6], ["condo", 2], ["townhouse", 2]]);
}

function bedsFor(type: PropertyType): number {
  switch (type) {
    case "apartment":
      return weighted([[0, 1], [1, 4], [2, 4], [3, 1]]);
    case "condo":
      return weighted([[1, 3], [2, 4], [3, 1]]);
    case "townhouse":
      return weighted([[2, 3], [3, 4], [4, 1]]);
    case "house":
      return weighted([[2, 2], [3, 5], [4, 4], [5, 1]]);
  }
}

function known(value: boolean): Checked<boolean> {
  return { status: "ok", value, source: SOURCE_NAME, asOf: AS_OF };
}

function tagsFor(mode: Mode, type: PropertyType, beds: number, hoa: number | undefined, hood: Neighborhood) {
  const isHouse = type === "house";
  const p: Partial<Record<Tag, number>> = {
    fenced_yard: isHouse ? 0.6 : type === "townhouse" ? 0.3 : 0,
    adu: isHouse ? (["Zilker", "East Austin", "Travis Heights"].includes(hood.name) ? 0.3 : 0.15) : 0,
    in_unit_laundry: { house: 0.95, townhouse: 0.85, condo: 0.7, apartment: 0.55 }[type],
    garage: { house: 0.75, townhouse: 0.7, condo: 0.35, apartment: 0.2 }[type],
    single_story: { house: 0.45, townhouse: 0.05, condo: 0.85, apartment: 0.9 }[type],
    pool: isHouse ? (hood.metro === "austin" ? 0.22 : 0.1) : 0.12,
    home_office: beds >= 3 ? 0.4 : 0.12,
  };
  if (mode === "buy" && isHouse) p.new_roof = 0.2;
  if (mode === "rent") {
    p.dog_ok = type === "house" ? 0.6 : 0.5;
    p.cat_ok = 0.75;
  }
  const tags: Partial<Record<Tag, Checked<boolean>>> = {};
  for (const [tag, prob] of Object.entries(p) as [Tag, number][]) {
    // About 30% of tags are simply not stated in the listing.
    if (chance(0.7)) tags[tag] = known(chance(prob));
  }
  // HOA is a listing field for sales, so "no HOA" is always known there.
  if (mode === "buy") tags.no_hoa = known(!hoa);
  return tags;
}

/** A listing whose type and bed count are set, not drawn. It is never stale. */
type Fixed = { type: PropertyType; beds: number };

function makeListing(hood: Neighborhood, mode: Mode, seq: number, fixed?: Fixed): Listing {
  const metro = METROS[hood.metro];
  const type = fixed?.type ?? propertyTypeFor(mode, hood);
  const beds = fixed?.beds ?? bedsFor(type);
  const baths = Math.max(1, Math.min(beds, roundTo(beds * between(0.6, 1.05), 0.5)));
  const nominalSqft = Math.round(NOMINAL_SQFT[beds]! * between(0.85, 1.18) * (type === "house" ? 1.08 : 0.95));
  const sqft = chance(0.9) ? roundTo(nominalSqft, 10) : undefined;
  const yearBuilt = chance(0.9) ? int(type === "house" ? hood.builtFrom : Math.max(hood.builtFrom, 1975), hood.builtTo) : undefined;

  let hoaMonthly: number | undefined;
  if (mode === "buy") {
    if (type === "condo") hoaMonthly = roundTo(between(280, 720), 5);
    else if (type === "townhouse") hoaMonthly = roundTo(between(140, 420), 5);
    else if (hood.name === "Mueller" || chance(0.2)) hoaMonthly = roundTo(between(45, 160), 5);
    else hoaMonthly = 0;
  }

  let price: number;
  if (mode === "buy") {
    const typeFactor = { house: 1, townhouse: 0.9, condo: 0.8, apartment: 0.8 }[type];
    price = roundTo(nominalSqft * hood.ppsf * typeFactor * between(0.86, 1.14), 5000);
  } else {
    const typeFactor = { house: 1.12, townhouse: 1.05, condo: 1.02, apartment: 1 }[type];
    price = roundTo(metro.baseRent[beds]! * hood.rentFactor * typeFactor * between(0.88, 1.12), 25);
  }

  const stale = !fixed && chance(0.08);
  const lastSeenDate = daysBefore(AS_OF, stale ? int(15, 40) : int(0, 6));
  const daysOnMarket = mode === "rent" ? int(1, 45) : Math.round(2 + 110 * rand() ** 2);

  const highRisk = chance(hood.floodShare);
  const zone = highRisk ? pick(["AE", "A"]) : pick(["X", "X", "X", "X (shaded)"]);

  const number = int(100, 4999);
  const street = pick(hood.streets);
  const unit = type === "apartment" || type === "condo" ? ` #${int(1, 4)}${String(int(1, 20)).padStart(2, "0")}` : "";

  return {
    id: `${hood.metro === "austin" ? "atx" : "sfp"}-${mode}-${String(seq).padStart(3, "0")}`,
    mode,
    address: `${number} ${street}${unit}`,
    neighborhood: hood.name,
    city: hood.city,
    state: hood.state,
    zip: hood.zip,
    metro: hood.metro,
    lat: Number((hood.lat + between(-0.009, 0.009)).toFixed(5)),
    lng: Number((hood.lng + between(-0.009, 0.009)).toFixed(5)),
    price,
    beds,
    baths,
    sqft,
    yearBuilt,
    propertyType: type,
    hoaMonthly,
    daysOnMarket,
    lastSeenDate,
    tags: tagsFor(mode, type, beds, hoaMonthly, hood),
    flood: { status: "ok", value: { zone, high_risk: highRisk }, source: FLOOD_SOURCE, asOf: AS_OF },
    source: { name: SOURCE_NAME, kind: "demo", asOf: AS_OF },
  };
}

const YARD_RENTALS: [string, PropertyType, number][] = [
  ["Pflugerville", "house", 2],
  ["Round Rock", "house", 3],
  ["Crestview", "townhouse", 2],
];

export function generate(): Listing[] {
  const listings: Listing[] = [];
  const seq = { "atx-rent": 0, "atx-buy": 0, "sfp-rent": 0, "sfp-buy": 0 } as Record<string, number>;
  NEIGHBORHOODS.forEach((hood, i) => {
    if (hood.metro === "south_bay") return; // Real listings only.
    // 120 total: 6 per neighborhood for the first 10 of each metro's list order, 5 after.
    const count = i % 11 < 5 ? 6 : 5;
    for (let k = 0; k < count; k++) {
      const mode: Mode = k % 2 === 0 ? "rent" : "buy";
      const key = `${hood.metro === "austin" ? "atx" : "sfp"}-${mode}`;
      seq[key] = (seq[key] ?? 0) + 1;
      listings.push(makeListing(hood, mode, seq[key]!));
    }
  });
  // Austin rentals at or under $2,500 whose listing states a fenced yard, so a
  // confirmed-only yard search has enough homes to compare. Added after the
  // seeded loop so the listings above stay the same.
  for (const [name, type, beds] of YARD_RENTALS) {
    const hood = NEIGHBORHOODS.find((h) => h.name === name)!;
    const l = makeListing(hood, "rent", ++seq["atx-rent"]!, { type, beds });
    l.tags.fenced_yard = known(true);
    listings.push(l);
  }
  return listings;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const listings = generate();
  const out = {
    notice: "DEMO DATA. Synthetic listings for the HomeFit demo. Not real homes, not for sale or rent.",
    asOf: AS_OF,
    seed: SEED,
    listings,
  };
  const path = fileURLToPath(new URL("../data/demo-listings.json", import.meta.url));
  writeFileSync(path, JSON.stringify(out, null, 2) + "\n");
  console.log(`wrote ${listings.length} listings to data/demo-listings.json`);
}
