export const TAGS = [
  "fenced_yard",
  "adu",
  "in_unit_laundry",
  "garage",
  "single_story",
  "pool",
  "home_office",
  "no_hoa",
  "new_roof",
  "dog_ok",
  "cat_ok",
] as const;
export type Tag = (typeof TAGS)[number];
/** Tags that only mean something for rentals, and only for sales. */
export const RENT_ONLY: Tag[] = ["dog_ok", "cat_ok"];
export const BUY_ONLY: Tag[] = ["no_hoa", "new_roof"];

/**
 * Facts only a listing's prose states: no listing feed carries a field for any
 * of them. Each one is an ask the query bank recorded and homefit could not
 * check (`docs/QUERY-BANK.md` rows 1, 3, 6, 21, 22). They are not tags, because
 * a tag is something a structured source can confirm and these never are.
 */
export const DESCRIPTION_ONLY_FACTS = ["fireplace", "hardwood_floors", "no_carpet", "primary_bed_main", "rv_parking", "no_broker_fee"] as const;
export type DescriptionOnlyFact = (typeof DESCRIPTION_ONLY_FACTS)[number];

/** Anything the description reader can state: a tag, or a description-only fact. */
export type Fact = Tag | DescriptionOnlyFact;

/** One fact a description states, with the words that say so. */
export interface DescriptionFact {
  fact: Fact;
  value: boolean;
  /** The words that say so, copied exactly out of the description. */
  evidence: string;
}

export const DESCRIPTION_FACT_LABELS: Record<DescriptionOnlyFact, string> = {
  fireplace: "Fireplace",
  hardwood_floors: "Wood floors",
  no_carpet: "No carpet",
  primary_bed_main: "Primary bed on main",
  rv_parking: "RV parking",
  no_broker_fee: "No broker fee",
};

export const PROPERTY_TYPES = ["house", "condo", "townhouse", "apartment"] as const;
export type PropertyType = (typeof PROPERTY_TYPES)[number];

export type Mode = "rent" | "buy";

/**
 * A checked fact. `ok` carries where the value came from and when.
 * DESIGN.md types tags as Checked<true>; v1 widens tags to Checked<boolean>
 * so a listing can say "no garage" and a hard must_have can exclude it.
 * An absent tag still means unknown, never false.
 */
export type Checked<T> =
  | { status: "ok"; value: T; source: string; asOf: string }
  | { status: "unverified"; reason: string }
  | { status: "not_in_listing" };

export interface Listing {
  id: string;
  mode: Mode;
  address: string;
  neighborhood: string;
  city: string;
  state: string;
  zip: string;
  metro: MetroId;
  lat: number;
  lng: number;
  price: number;
  beds: number;
  baths: number;
  sqft?: number;
  yearBuilt?: number;
  propertyType: PropertyType;
  hoaMonthly?: number;
  daysOnMarket: number;
  lastSeenDate: string;
  /** The listing's own description text, when its source carries one. No source homefit reads today does. */
  description?: string;
  /**
   * What `src/data/extract.ts` read out of `description`. Derived, never
   * authored: the data boundary recomputes it from the text on every load, so a
   * snapshot cannot assert a fact its own text does not state.
   */
  descriptionFacts?: readonly DescriptionFact[];
  /**
   * Set by the data boundary on load when a sale price per square foot is under
   * a quarter of its metro's median: a fractional share, a lot or a typo more
   * often than a bargain. Derived, never authored, like `descriptionFacts`.
   */
  priceCheck?: string;
  /**
   * Set on load when a rental's listed size can't be right for its rent; the
   * size is then dropped from `sqft`. See withSizeChecks.
   */
  sizeCheck?: string;
  tags: Partial<Record<Tag, Checked<boolean>>>;
  flood: Checked<{ zone: string; high_risk: boolean }>;
  source: { name: string; kind: "demo" | "rentcast"; url?: string; asOf: string };
}

export type MetroId = "austin" | "sf_peninsula" | "south_bay";

export const TAG_LABELS: Record<Tag, string> = {
  fenced_yard: "Fenced yard",
  adu: "ADU / guest unit",
  in_unit_laundry: "In-unit laundry",
  garage: "Garage",
  single_story: "Single story",
  pool: "Pool",
  home_office: "Home office",
  no_hoa: "No HOA",
  new_roof: "New roof",
  dog_ok: "Dogs allowed",
  cat_ok: "Cats allowed",
};

/**
 * The watch-out line a card gets when the listing doesn't state a criterion.
 * The widget uses the same text to skip a line that repeats a "not stated" chip.
 */
export const notStatedWatch = (tag: Tag) => `${TAG_LABELS[tag]}: not stated in the listing`;
export const SQFT_NOT_STATED = "Square footage not stated";
export const YEAR_BUILT_NOT_STATED = "Year built not stated";

/** Lower-case nouns for "<tag>: not stated" chips on result cards. */
export const TAG_SHORT: Record<Tag, string> = {
  fenced_yard: "yard",
  adu: "ADU",
  in_unit_laundry: "laundry",
  garage: "garage",
  single_story: "single story",
  pool: "pool",
  home_office: "office",
  no_hoa: "HOA",
  new_roof: "roof",
  dog_ok: "dogs",
  cat_ok: "cats",
};
