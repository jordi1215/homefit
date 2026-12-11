import pkg from "../../package.json" with { type: "json" };
import { defaultSource, type ListingSource } from "../data/source.js";

export interface Health {
  ok: true;
  data: { kind: ListingSource["kind"]; asOf: string; listings: number };
  version: string;
}

/**
 * What /health answers: which snapshot is loaded, its date, how many listings
 * it holds, and the package version. It reads the snapshot already in memory,
 * so it makes no network call and never touches RentCast.
 */
export function health(source: ListingSource = defaultSource): Health {
  return { ok: true, data: { kind: source.kind, asOf: source.asOf, listings: source.all().length }, version: pkg.version };
}
