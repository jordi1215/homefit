import { existsSync, readFileSync } from "node:fs";
import demo from "../../data/demo-listings.json" with { type: "json" };
import type { Listing } from "../types.js";
import { withDescriptionFacts } from "./extract.js";
import type { ListingSnapshot } from "./rentcast.js";

/** What the cards, the compare view and the tool text print as the data's provenance. */
export const DEMO_LABEL = "Demo data, not for sale";
export const RENTCAST_LABEL = "Listing data via RentCast API";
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

export class SnapshotSource implements ListingSource {
  readonly asOf: string;
  readonly label: string;
  private readonly listings: readonly Listing[];
  private readonly index: Map<string, Listing>;

  constructor(
    readonly kind: ListingSource["kind"],
    data: { asOf: string; listings: Listing[] },
    label = kind === "demo" ? DEMO_LABEL : RENTCAST_LABEL,
  ) {
    this.asOf = data.asOf;
    this.label = label;
    // Every listing's description is read here, once per load, so one boundary
    // owns it: no handler, card or filter downstream parses listing text, and a
    // source that carries no description (every source today) is passed through
    // untouched. See src/data/extract.ts.
    this.listings = data.listings.map(withDescriptionFacts);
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
