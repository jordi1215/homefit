import { existsSync, readFileSync } from "node:fs";
import demo from "../../data/demo-listings.json" with { type: "json" };
import type { Listing } from "../types.js";
import { withDescriptionFacts } from "./extract.js";
import type { ListingSnapshot } from "./rentcast.js";

/** What the cards, the compare view and the tool text print as the data's provenance. */
export const DEMO_LABEL = "Demo data, not for sale";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Dec 12, 2026" from "2026-12-12". */
export function longDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${MONTHS[m! - 1]} ${d}, ${y}`;
}

/** A snapshot is not live, so its label carries the day it was fetched. */
export function rentcastLabel(asOf: string): string {
  return `RentCast listings as of ${longDate(asOf)}`;
}

/**
 * What the tool text tells the model about the data, so it can tell the user:
 * synthetic homes, or real ones as of a date and not live.
 */
export function dataNote(d: { kind: ListingSource["kind"]; asOf: string }): string {
  return d.kind === "demo" ? "DEMO DATA: synthetic listings, not real homes" : `real listings, a RentCast snapshot as of ${longDate(d.asOf)}, not live`;
}
/**
 * Shown when a RentCast snapshot is there but cannot be read as listings. The
 * app still answers, from demo data, and the label says which data it is: a
 * silent fallback would have the user reading synthetic homes as real ones.
 */
export const DEMO_FALLBACK_LABEL = "Demo data (listing snapshot unreadable), not for sale";

/**
 * Where listings come from. Two snapshots implement it: the committed demo
 * listings, and a RentCast snapshot written by scripts/fetch-rentcast.ts.
 * Nothing else in the server reads listing JSON directly, and nothing at
 * runtime calls a listings API.
 */
export interface ListingSource {
  readonly kind: "demo" | "rentcast";
  /** The snapshot date. Freshness is measured against it, not the wall clock. */
  readonly asOf: string;
  /** One line of provenance, shown to the user with every result. */
  readonly label: string;
  all(): readonly Listing[];
  byId(id: string): Listing | undefined;
}

/** The provenance block every tool output carries. One source of truth for the label. */
export function dataInfo(source: ListingSource): { kind: ListingSource["kind"]; asOf: string; label: string } {
  return { kind: source.kind, asOf: source.asOf, label: source.label };
}

/** Under this share of the metro's median price per square foot, a sale listing gets a price check. */
export const PRICE_CHECK_SHARE = 0.25;

/**
 * Flags sale listings priced far under their metro's median per square foot.
 * Real feeds carry part-ownership shares and lots typed as houses: on the first
 * RentCast fetch, a "3 bed house" in Austin at $32,000. The listing stays in,
 * with the reason on its card, and ranks below whole homes.
 */
export function withPriceChecks(listings: Listing[]): Listing[] {
  const median = new Map<string, number>();
  for (const metro of new Set(listings.map((l) => l.metro))) {
    const ppsf = listings
      .filter((l) => l.metro === metro && l.mode === "buy" && l.sqft)
      .map((l) => l.price / l.sqft!)
      .sort((a, b) => a - b);
    if (ppsf.length) median.set(metro, ppsf[Math.floor(ppsf.length / 2)]!);
  }
  const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
  return listings.map((l) => {
    const m = median.get(l.metro);
    if (l.mode !== "buy" || !l.sqft || !m || l.price / l.sqft >= m * PRICE_CHECK_SHARE) return l;
    return { ...l, priceCheck: `${usd(l.price / l.sqft)}/sq ft against about ${usd(m)} for homes for sale nearby: check it's a whole home, not a share or a lot` };
  });
}

export class SnapshotSource implements ListingSource {
  readonly asOf: string;
  readonly label: string;
  private readonly listings: readonly Listing[];
  private readonly index: Map<string, Listing>;

  constructor(
    readonly kind: ListingSource["kind"],
    data: { asOf: string; listings: Listing[] },
    label = kind === "demo" ? DEMO_LABEL : rentcastLabel(data.asOf),
  ) {
    this.asOf = data.asOf;
    this.label = label;
    // Every listing's description is read here, once per load, so one boundary
    // owns it: no handler, card or filter downstream parses listing text, and a
    // source that carries no description (every source today) is passed through
    // untouched. See src/data/extract.ts.
    this.listings = withPriceChecks(data.listings.map(withDescriptionFacts));
    this.index = new Map(this.listings.map((l) => [l.id, l]));
  }

  all() {
    return this.listings;
  }

  byId(id: string) {
    return this.index.get(id);
  }
}

export class DemoListingSource extends SnapshotSource {
  constructor(data: { asOf: string; listings: Listing[] } = demo as unknown as { asOf: string; listings: Listing[] }, label = DEMO_LABEL) {
    super("demo", data, label);
  }
}

export const RENTCAST_SNAPSHOT = new URL("../../data/rentcast-snapshot.json", import.meta.url);

/**
 * The RentCast snapshot when one is present and holds listings, otherwise the
 * labeled demo data. A snapshot that is missing, empty, truncated, not JSON or
 * not the shape this reads can never take the server down with it: the function
 * is called once at import, so a throw here would be a dead Vercel function and
 * a host that sees no tools at all. Parsing happens here and nowhere else.
 */
export function loadSource(snapshot: URL = RENTCAST_SNAPSHOT): ListingSource {
  if (!existsSync(snapshot)) return new DemoListingSource();
  try {
    const data = JSON.parse(readFileSync(snapshot, "utf8")) as ListingSnapshot;
    if (!Array.isArray(data?.listings) || typeof data.asOf !== "string") throw new Error("expected {asOf: string, listings: []}");
    if (data.listings.length) return new SnapshotSource("rentcast", data);
    console.error(`listing snapshot ${snapshot.pathname} holds no listings; using demo data`);
  } catch (err) {
    console.error(`listing snapshot ${snapshot.pathname} could not be read; using demo data`, err);
    return new DemoListingSource(undefined, DEMO_FALLBACK_LABEL);
  }
  return new DemoListingSource();
}

/** HOMEFIT_DATA=demo pins the demo listings, so tests and their screenshots stay the same once a snapshot is committed. */
export const defaultSource: ListingSource = process.env.HOMEFIT_DATA === "demo" ? new DemoListingSource() : loadSource();
