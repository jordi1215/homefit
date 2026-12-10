import demo from "../../data/demo-listings.json" with { type: "json" };
import type { Listing } from "../types.js";

/**
 * Where listings come from. v1 has one implementation, the committed demo
 * snapshot. A licensed feed (RentCast, an MLS via RESO) implements the same
 * interface later; nothing else in the server reads the JSON directly.
 */
export interface ListingSource {
  readonly kind: "demo" | "rentcast";
  /** The snapshot date. Freshness is measured against it, not the wall clock. */
  readonly asOf: string;
  all(): readonly Listing[];
  byId(id: string): Listing | undefined;
}

export class DemoListingSource implements ListingSource {
  readonly kind = "demo" as const;
  readonly asOf: string;
  private readonly listings: readonly Listing[];
  private readonly index: Map<string, Listing>;

  constructor(data: { asOf: string; listings: Listing[] } = demo as unknown as { asOf: string; listings: Listing[] }) {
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

export const defaultSource: ListingSource = new DemoListingSource();
