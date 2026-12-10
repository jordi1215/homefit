import { DemoListingSource } from "../../src/data/source.js";
import type { Checked, Listing, Tag } from "../../src/types.js";

export const AS_OF = "2026-12-09";
const yes: Checked<boolean> = { status: "ok", value: true, source: "fixture", asOf: AS_OF };
const no: Checked<boolean> = { status: "ok", value: false, source: "fixture", asOf: AS_OF };

/** A Zilker rental with sensible defaults; override what a test needs. */
export function listing(id: string, over: Partial<Listing> & { has?: Tag[]; lacks?: Tag[] } = {}): Listing {
  const { has = [], lacks = [], ...rest } = over;
  const tags: Listing["tags"] = {};
  for (const t of has) tags[t] = yes;
  for (const t of lacks) tags[t] = no;
  return {
    id,
    mode: "rent",
    address: `${id} Kinney Ave`,
    neighborhood: "Zilker",
    city: "Austin",
    state: "TX",
    zip: "78704",
    metro: "austin",
    lat: 30.2585,
    lng: -97.7695,
    price: 2000,
    beds: 2,
    baths: 1,
    sqft: 900,
    propertyType: "apartment",
    daysOnMarket: 10,
    lastSeenDate: "2026-12-08",
    tags,
    flood: { status: "ok", value: { zone: "X", high_risk: false }, source: "fixture", asOf: AS_OF },
    source: { name: "fixture", kind: "demo", asOf: AS_OF },
    ...rest,
  };
}

export function sourceOf(listings: Listing[]) {
  return new DemoListingSource({ asOf: AS_OF, listings });
}
