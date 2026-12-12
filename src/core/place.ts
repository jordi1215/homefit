import { ANCHORS, METROS, NEIGHBORHOODS, findAnchor, haversineKm, normalizePlace } from "../data/places.js";
import type { Listing, MetroId } from "../types.js";

export const NEAR_RADIUS_KM = 4;

export type PlaceMatch =
  | {
      ok: true;
      label: string;
      test: (l: Listing) => boolean;
      status: "applied" | "approximated";
      /** The covered metro the place falls in. The only part of a place argument that is ever logged. */
      metro: MetroId;
      note?: string;
      /** Where the place sits, for "nearby area" suggestions. Absent for a whole metro. */
      center?: { lat: number; lng: number };
    }
  | { ok: false; message: string };

/** The mean center of some neighborhoods. */
function centerOf(hoods: { lat: number; lng: number }[]): { lat: number; lng: number } {
  return { lat: hoods.reduce((s, h) => s + h.lat, 0) / hoods.length, lng: hoods.reduce((s, h) => s + h.lng, 0) / hoods.length };
}

const COVERED = Object.values(METROS).map((m) => m.label);

/** Word-boundary "contains", so "austin" does not match "austinite". */
function mentions(q: string, name: string): boolean {
  const esc = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z])${esc}([^a-z]|$)`).test(q);
}

function nearMatch(anchor: (typeof ANCHORS)[number]): PlaceMatch {
  return {
    ok: true,
    label: `Near ${anchor.name}`,
    test: (l) => haversineKm(l.lat, l.lng, anchor.lat, anchor.lng) <= NEAR_RADIUS_KM,
    status: "approximated",
    metro: anchor.metro,
    note: `Within ${NEAR_RADIUS_KM} km (2.5 mi) of ${anchor.name}, straight line.`,
    center: { lat: anchor.lat, lng: anchor.lng },
  };
}

export function resolvePlace(raw: string): PlaceMatch {
  const q = normalizePlace(raw);

  const zip = q.match(/\b\d{5}\b/)?.[0];
  if (zip) {
    const hoods = NEIGHBORHOODS.filter((h) => h.zip === zip);
    if (hoods.length) return { ok: true, label: `ZIP ${zip}`, test: (l) => l.zip === zip, status: "applied", metro: hoods[0]!.metro, center: centerOf(hoods) };
  }

  const anchor = findAnchor(q);
  const nearAnchor = anchor ? nearMatch(anchor) : undefined;
  // "near X" means a radius around X, even when X also names a neighborhood.
  if (nearAnchor && /^(near|by|close to|around)\s/.test(q)) return nearAnchor;

  // Longest name first, so "South San Francisco" wins over "San Francisco".
  const hoodNames = NEIGHBORHOODS.flatMap((h) => [h.name, ...h.aliases].map((name) => ({ h, name: normalizePlace(name) })))
    .sort((x, y) => y.name.length - x.name.length);
  const hood = hoodNames.find(({ name }) => mentions(q, name))?.h;
  if (hood) {
    const sameCity = NEIGHBORHOODS.filter((h) => h.city === hood.city).length;
    // A city that is one neighborhood in the gazetteer (Palo Alto) matches by city.
    if (normalizePlace(hood.city) === normalizePlace(hood.name) && sameCity === 1) {
      return { ok: true, label: `${hood.city}, ${hood.state}`, test: (l) => l.city === hood.city, status: "applied", metro: hood.metro, center: centerOf([hood]) };
    }
    return {
      ok: true,
      label: `${hood.name}, ${hood.city}`,
      test: (l) => l.neighborhood === hood.name,
      status: "applied",
      metro: hood.metro,
      center: centerOf([hood]),
    };
  }

  if (nearAnchor) return nearAnchor;

  const cities = [...new Set(NEIGHBORHOODS.map((h) => h.city))].sort((x, y) => y.length - x.length);
  const city = cities.find((c) => mentions(q, normalizePlace(c)));
  if (city) {
    const metro = NEIGHBORHOODS.find((h) => h.city === city)!.metro;
    if (city === "Austin") {
      return { ok: true, label: METROS.austin.label, test: (l) => l.metro === metro, status: "applied", metro };
    }
    return { ok: true, label: city, test: (l) => l.city === city, status: "applied", metro, center: centerOf(NEIGHBORHOODS.filter((h) => h.city === city)) };
  }

  for (const m of Object.values(METROS)) {
    const alias = m.aliases.find((a) => mentions(q, a));
    if (alias) {
      const approx = alias === "bay area" || alias === "silicon valley";
      return {
        ok: true,
        label: m.label,
        test: (l) => l.metro === m.id,
        status: approx ? "approximated" : "applied",
        metro: m.id,
        note: approx ? "The demo data covers the SF Peninsula only, not the whole Bay Area." : undefined,
      };
    }
  }

  return {
    ok: false,
    message: `"${raw}" is outside the demo data. Covered areas: ${COVERED.join(" and ")}. Try a city, neighborhood or ZIP there, or "near" a place such as ${ANCHORS.slice(0, 3)
      .map((a) => a.name)
      .join(", ")}.`,
  };
}
