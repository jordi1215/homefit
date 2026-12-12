import { NEIGHBORHOODS, haversineKm, metroFor } from "./places.js";
import type { Listing, MetroId, Mode, PropertyType } from "../types.js";

/**
 * Turns RentCast listings into homefit listings. Runtime code only ever reads
 * a snapshot file that scripts/fetch-rentcast.ts wrote; nothing here calls RentCast.
 */

/** The RentCast listing fields homefit reads. Everything else is dropped, agent contacts included. */
export interface RentCastListing {
  id: string;
  formattedAddress?: string;
  addressLine1?: string;
  /** The unit: "Apt 208". Without it, two units at one building read as the same home. */
  addressLine2?: string;
  city?: string;
  state?: string;
  zipCode?: string;
  latitude?: number;
  longitude?: number;
  propertyType?: string;
  bedrooms?: number;
  bathrooms?: number;
  squareFootage?: number;
  yearBuilt?: number;
  hoa?: { fee?: number };
  status?: string;
  price?: number;
  daysOnMarket?: number;
  lastSeenDate?: string;
}

export const RENTCAST_SOURCE = "RentCast API";

const TYPES: Record<string, PropertyType> = {
  "Single Family": "house",
  Condo: "condo",
  Townhouse: "townhouse",
  Apartment: "apartment",
  "Multi-Family": "apartment",
};

/**
 * RentCast's city as a person writes it. Its Dec 2026 sale feed filed 24 Los
 * Gatos homes (ZIPs 95030 and 95032) under "Losgatos_1", which no one searches
 * for and which kept them out of the South Bay. A trailing feed tag goes, and
 * known run-together names get their space back.
 */
const CITY_FIXES: Record<string, string> = { Losgatos: "Los Gatos" };
export function cleanCity(raw: string): string {
  const city = raw.replace(/_\d+$/, "").trim();
  return CITY_FIXES[city] ?? city;
}

/** How far a listing may be from a covered neighborhood's center to be filed under it. */
const HOOD_KM = 2.5;

function neighborhoodFor(lat: number, lng: number, metro: MetroId, city: string): string {
  let best: { name: string; km: number } | undefined;
  for (const h of NEIGHBORHOODS) {
    if (h.metro !== metro) continue;
    const km = haversineKm(lat, lng, h.lat, h.lng);
    if (km <= HOOD_KM && (!best || km < best.km)) best = { name: h.name, km };
  }
  return best?.name ?? city;
}

/**
 * One RentCast listing as a homefit listing, or undefined when it lacks what a card needs
 * (location, price, beds, baths) or is a type homefit doesn't show (land, manufactured).
 * RentCast states no pets, yard, laundry or garage, so those tags stay unknown, never false.
 *
 * No description either: RentCast's published listing schema has no description or
 * remarks field, and it does not take listings from the MLS, where agent remarks live
 * (`notes/research/03-enrichment.md` §10). So nothing here sets `Listing.description`
 * and `src/data/extract.ts` reads nothing on this path. A feed that does carry remarks,
 * such as Buildium's MITS XML (`docs/REAL-DATA-PLAN.md`), has only that field to set.
 */
export function toListing(r: RentCastListing, opts: { mode: Mode; metro: MetroId; asOf: string }): Listing | undefined {
  const propertyType = r.propertyType ? TYPES[r.propertyType] : undefined;
  const { latitude: lat, longitude: lng, price, bedrooms: beds, bathrooms: baths } = r;
  if (!propertyType || lat === undefined || lng === undefined || !price || beds === undefined || baths === undefined) return undefined;
  if (!r.city || !r.state || !r.zipCode || !r.lastSeenDate) return undefined;

  const city = cleanCity(r.city);
  const metro = metroFor(city, opts.metro);
  const listing: Listing = {
    id: `rc:${r.id}`,
    mode: opts.mode,
    address: r.addressLine1 ? [r.addressLine1, r.addressLine2].filter(Boolean).join(" ") : (r.formattedAddress ?? r.id),
    neighborhood: neighborhoodFor(lat, lng, metro, city),
    city,
    state: r.state,
    zip: r.zipCode,
    metro,
    lat,
    lng,
    price,
    beds,
    baths,
    sqft: r.squareFootage,
    yearBuilt: r.yearBuilt,
    propertyType,
    daysOnMarket: r.daysOnMarket ?? 0,
    lastSeenDate: r.lastSeenDate.slice(0, 10),
    tags: {},
    flood: { status: "not_in_listing" },
    source: { name: RENTCAST_SOURCE, kind: "rentcast", asOf: opts.asOf },
  };
  const fee = r.hoa?.fee;
  if (opts.mode === "buy" && fee !== undefined && fee > 0) {
    // A fee on file means there is an HOA. No fee on file means unknown, not "no HOA".
    listing.hoaMonthly = fee;
    listing.tags.no_hoa = { status: "ok", value: false, source: RENTCAST_SOURCE, asOf: opts.asOf };
  }
  return listing;
}

/** What scripts/fetch-rentcast.ts writes and the server reads. */
export interface ListingSnapshot {
  notice: string;
  asOf: string;
  listings: Listing[];
}
