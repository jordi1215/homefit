import { existsSync, readFileSync } from "node:fs";
import demo from "../../data/demo-listings.json" with { type: "json" };
import type { Listing } from "../types.js";
import type { ListingSnapshot } from "./rentcast.js";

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
  all(): readonly Listing[];
  byId(id: string): Listing | undefined;
}

export class SnapshotSource implements ListingSource {
  readonly asOf: string;
  private readonly listings: readonly Listing[];
  private readonly index: Map<string, Listing>;

  constructor(
    readonly kind: ListingSource["kind"],
    data: { asOf: string; listings: Listing[] },
  ) {
    this.asOf = data.asOf;
    this.listings = data.listings;
    this.index = new Map(data.listings.map((l) => [l.id, l]));
  }

  all() {
    return this.listings;
  }

  byId(id: string) {
    return this.index.get(id);
  }
}

export class DemoListingSource extends SnapshotSource {
  constructor(data: { asOf: string; listings: Listing[] } = demo as unknown as { asOf: string; listings: Listing[] }) {
    super("demo", data);
  }
}

export const RENTCAST_SNAPSHOT = new URL("../../data/rentcast-snapshot.json", import.meta.url);

/** The RentCast snapshot when one is present and has listings, otherwise the labeled demo data. */
export function loadSource(snapshot: URL = RENTCAST_SNAPSHOT): ListingSource {
  if (existsSync(snapshot)) {
    const data = JSON.parse(readFileSync(snapshot, "utf8")) as ListingSnapshot;
    if (data.listings?.length) return new SnapshotSource("rentcast", data);
  }
  return new DemoListingSource();
}

export const defaultSource: ListingSource = loadSource();
