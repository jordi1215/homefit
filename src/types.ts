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
  tags: Partial<Record<Tag, Checked<boolean>>>;
  flood: Checked<{ zone: string; high_risk: boolean }>;
  source: { name: string; kind: "demo" | "rentcast"; url?: string; asOf: string };
}

export type MetroId = "austin" | "sf_peninsula";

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
