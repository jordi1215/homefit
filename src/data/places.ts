import type { MetroId } from "../types.js";

/** Neighborhoods covered by the demo data. Centers are real; listings are not. */
export interface Neighborhood {
  name: string;
  aliases: string[];
  city: string;
  state: string;
  zip: string;
  metro: MetroId;
  lat: number;
  lng: number;
  streets: string[];
  /** Buy price per square foot, USD. */
  ppsf: number;
  /** Rent multiplier against the metro base rent. */
  rentFactor: number;
  /** Share of listings in a FEMA high-risk zone (A/AE) in the demo table. */
  floodShare: number;
  builtFrom: number;
  builtTo: number;
}

export interface Metro {
  id: MetroId;
  label: string;
  aliases: string[];
  state: string;
  /** Monthly rent by bedroom count (0 = studio) before the neighborhood factor. */
  baseRent: number[];
  propertyTaxRate: number;
  insuranceRate: number;
}

export const METROS: Record<MetroId, Metro> = {
  austin: {
    id: "austin",
    label: "Austin, TX",
    aliases: ["austin", "austin tx", "austin, tx", "atx", "central texas"],
    state: "TX",
    baseRent: [1150, 1350, 1750, 2300, 2900, 3500],
    propertyTaxRate: 0.0181,
    insuranceRate: 0.0055,
  },
  sf_peninsula: {
    id: "sf_peninsula",
    label: "SF Peninsula, CA",
    aliases: [
      "sf peninsula",
      "the peninsula",
      "peninsula",
      "bay area",
      "san mateo county",
      "silicon valley",
    ],
    state: "CA",
    baseRent: [2400, 2950, 3850, 5200, 6800, 8200],
    propertyTaxRate: 0.0115,
    insuranceRate: 0.0028,
  },
  // Real listings only: the demo generator covers Austin and the Peninsula.
  south_bay: {
    id: "south_bay",
    label: "South Bay, CA",
    aliases: ["south bay", "santa clara county", "san jose area", "cupertino area"],
    state: "CA",
    baseRent: [2300, 2850, 3650, 4900, 6300, 7600],
    propertyTaxRate: 0.0118,
    insuranceRate: 0.0028,
  },
};

const n = (
  name: string,
  aliases: string[],
  city: string,
  zip: string,
  metro: MetroId,
  lat: number,
  lng: number,
  streets: string[],
  ppsf: number,
  rentFactor: number,
  floodShare: number,
  builtFrom: number,
  builtTo: number,
): Neighborhood => ({
  name,
  aliases,
  city,
  state: metro === "austin" ? "TX" : "CA",
  zip,
  metro,
  lat,
  lng,
  streets,
  ppsf,
  rentFactor,
  floodShare,
  builtFrom,
  builtTo,
});

export const NEIGHBORHOODS: Neighborhood[] = [
  n("Zilker", ["barton hills"], "Austin", "78704", "austin", 30.2585, -97.7695, ["Kinney Ave", "Bluebonnet Ln", "Rabb Rd", "Del Curto Rd"], 610, 1.3, 0.25, 1940, 2022),
  n("Travis Heights", ["south congress", "soco"], "Austin", "78704", "austin", 30.2475, -97.7435, ["Travis Heights Blvd", "Kenwood Ave", "Alameda Dr", "Monroe St"], 590, 1.25, 0.2, 1930, 2021),
  n("Mueller", [], "Austin", "78723", "austin", 30.2985, -97.7055, ["Aldrich St", "Berkman Dr", "Philomena St", "Tilley St"], 440, 1.15, 0.0, 2008, 2024),
  n("Hyde Park", [], "Austin", "78751", "austin", 30.3055, -97.7295, ["Avenue F", "Speedway", "Avenue H", "W 43rd St"], 500, 1.1, 0.05, 1915, 2015),
  n("East Austin", ["holly", "east cesar chavez", "east side"], "Austin", "78702", "austin", 30.2595, -97.7225, ["E 6th St", "Holly St", "Chicon St", "Pedernales St"], 470, 1.15, 0.2, 1935, 2024),
  n("Crestview", [], "Austin", "78757", "austin", 30.3465, -97.7325, ["Woodrow Ave", "Arroyo Seco", "Pasadena Dr", "Justin Ln"], 420, 1.0, 0.05, 1950, 2020),
  n("Allandale", [], "Austin", "78757", "austin", 30.3425, -97.7485, ["Shoal Creek Blvd", "Greenlawn Pkwy", "Twin Oaks Dr", "Bullard Dr"], 440, 1.05, 0.1, 1955, 2020),
  n("North Loop", [], "Austin", "78751", "austin", 30.3185, -97.7205, ["N Loop Blvd", "Avenue A", "Duval St", "E 53rd St"], 450, 1.0, 0.05, 1940, 2022),
  n("Downtown Austin", ["rainey street", "rainey"], "Austin", "78701", "austin", 30.2665, -97.7425, ["Rainey St", "W 5th St", "Brazos St", "San Jacinto Blvd"], 640, 1.35, 0.1, 2000, 2024),
  n("North Burnet", ["the domain", "domain"], "Austin", "78758", "austin", 30.4015, -97.7255, ["Burnet Rd", "Kramer Ln", "Braker Ln", "Esperanza Crossing"], 340, 1.0, 0.0, 1985, 2024),
  n("Round Rock", [], "Round Rock", "78664", "austin", 30.5085, -97.6785, ["Mays St", "Sunrise Rd", "Red Bud Ln", "Gattis School Rd"], 230, 0.85, 0.05, 1985, 2024),
  n("Pflugerville", [], "Pflugerville", "78660", "austin", 30.4395, -97.6205, ["Pecan St", "Railroad Ave", "Kelly Ln", "Pfennig Ln"], 215, 0.82, 0.05, 1990, 2024),
  n("Palo Alto", ["old palo alto", "downtown north", "professorville"], "Palo Alto", "94301", "sf_peninsula", 37.4445, -122.1605, ["Waverley St", "Bryant St", "Cowper St", "Webster St"], 1850, 1.25, 0.05, 1910, 2022),
  n("Menlo Park", ["allied arts", "willows"], "Menlo Park", "94025", "sf_peninsula", 37.4525, -122.1825, ["Santa Cruz Ave", "Oak Grove Ave", "Middle Ave", "Willow Rd"], 1500, 1.2, 0.15, 1925, 2022),
  n("Redwood City", ["mount carmel", "downtown redwood city"], "Redwood City", "94063", "sf_peninsula", 37.4855, -122.2355, ["Broadway", "Jefferson Ave", "Brewster Ave", "Hudson St"], 1080, 1.05, 0.2, 1920, 2024),
  n("San Mateo", ["downtown san mateo", "baywood"], "San Mateo", "94401", "sf_peninsula", 37.5635, -122.3255, ["B St", "Ellsworth Ave", "Laurel Ave", "N Claremont St"], 1050, 1.0, 0.2, 1920, 2024),
  n("Burlingame", [], "Burlingame", "94010", "sf_peninsula", 37.5795, -122.3485, ["Howard Ave", "Bellevue Ave", "Primrose Rd", "Burlingame Ave"], 1350, 1.15, 0.1, 1915, 2020),
  n("San Carlos", [], "San Carlos", "94070", "sf_peninsula", 37.5075, -122.2605, ["Laurel St", "Elm St", "Cedar St", "Walnut St"], 1150, 1.05, 0.05, 1930, 2020),
  n("Mountain View", ["old mountain view"], "Mountain View", "94041", "sf_peninsula", 37.3945, -122.0805, ["Castro St", "Dana St", "Calderon Ave", "Mercy St"], 1250, 1.1, 0.0, 1950, 2024),
  n("Belmont", [], "Belmont", "94002", "sf_peninsula", 37.5205, -122.2765, ["Ralston Ave", "Hill St", "Carlmont Dr", "Alameda de las Pulgas"], 1080, 1.0, 0.05, 1945, 2020),
  n("Daly City", ["westlake"], "Daly City", "94015", "sf_peninsula", 37.6885, -122.4705, ["Westlake Ave", "Skyline Blvd", "Southgate Ave", "Lake Merced Blvd"], 780, 0.85, 0.0, 1945, 2015),
  n("South San Francisco", ["south city", "ssf"], "South San Francisco", "94080", "sf_peninsula", 37.6555, -122.4085, ["Grand Ave", "Linden Ave", "Spruce Ave", "Orange Ave"], 740, 0.85, 0.15, 1940, 2024),
  // South Bay: real listings only, no demo homes. Centers are real.
  n("Cupertino", ["monta vista", "rancho rinconada"], "Cupertino", "95014", "south_bay", 37.323, -122.0322, ["Stevens Creek Blvd", "De Anza Blvd", "Bubb Rd", "Homestead Rd"], 1500, 1.15, 0.0, 1955, 2022),
  n("Sunnyvale", ["downtown sunnyvale", "murphy avenue"], "Sunnyvale", "94086", "south_bay", 37.3688, -122.0363, ["Murphy Ave", "Mathilda Ave", "Evelyn Ave", "Washington Ave"], 1300, 1.1, 0.05, 1950, 2024),
  n("Santa Clara", [], "Santa Clara", "95050", "south_bay", 37.3541, -121.9552, ["El Camino Real", "Homestead Rd", "Lafayette St", "Benton St"], 1050, 1.0, 0.05, 1950, 2024),
  n("Willow Glen", [], "San Jose", "95125", "south_bay", 37.301, -121.899, ["Lincoln Ave", "Minnesota Ave", "Bird Ave", "Willow St"], 900, 0.95, 0.1, 1925, 2020),
  n("Downtown San Jose", ["sofa district"], "San Jose", "95113", "south_bay", 37.3337, -121.8907, ["Santa Clara St", "San Fernando St", "1st St", "2nd St"], 750, 0.95, 0.05, 1960, 2024),
  n("Campbell", [], "Campbell", "95008", "south_bay", 37.2872, -121.95, ["Campbell Ave", "Winchester Blvd", "Hamilton Ave", "Union Ave"], 1000, 1.0, 0.05, 1950, 2020),
  n("Saratoga", [], "Saratoga", "95070", "south_bay", 37.2638, -122.023, ["Saratoga Ave", "Big Basin Way", "Prospect Rd", "Fruitvale Ave"], 1500, 1.2, 0.0, 1950, 2020),
];

/** Named places used for commutes and "near X". */
export interface Anchor {
  name: string;
  aliases: string[];
  metro: MetroId;
  lat: number;
  lng: number;
  /** A name short enough for a result-card chip, when `name` is too long. */
  short?: string;
}

const a = (name: string, aliases: string[], metro: MetroId, lat: number, lng: number, short?: string): Anchor => ({
  name,
  aliases,
  metro,
  lat,
  lng,
  short,
});

export const ANCHORS: Anchor[] = [
  a("Downtown Austin", ["downtown austin", "congress ave", "texas capitol", "capitol"], "austin", 30.2672, -97.7431, "Downtown"),
  a("UT Austin", ["ut austin", "ut", "university of texas", "ut campus"], "austin", 30.2849, -97.7341),
  a("The Domain", ["the domain", "domain"], "austin", 30.4021, -97.7253, "Domain"),
  a("Austin airport (AUS)", ["aus", "austin airport", "austin-bergstrom", "airport"], "austin", 30.1975, -97.6664, "AUS"),
  a("Tesla Gigafactory Texas", ["tesla", "gigafactory", "giga texas"], "austin", 30.2222, -97.617, "Tesla"),
  a("Apple Austin campus", ["apple austin", "apple parmer"], "austin", 30.4292, -97.7096, "Apple"),
  a("Zilker Park", ["zilker park", "barton springs"], "austin", 30.2669, -97.7729, "Zilker"),
  a("Stanford University", ["stanford", "stanford university"], "sf_peninsula", 37.4275, -122.1697, "Stanford"),
  a("Caltrain Menlo Park", ["caltrain menlo park", "menlo park caltrain", "menlo park station"], "sf_peninsula", 37.4545, -122.1823, "Caltrain"),
  a("Caltrain Palo Alto", ["caltrain palo alto", "palo alto caltrain", "palo alto station"], "sf_peninsula", 37.443, -122.165, "Caltrain"),
  a("Caltrain Redwood City", ["caltrain redwood city", "redwood city caltrain"], "sf_peninsula", 37.4855, -122.2318, "Caltrain"),
  a("Caltrain San Mateo", ["caltrain san mateo", "san mateo caltrain"], "sf_peninsula", 37.568, -122.324, "Caltrain"),
  a("Caltrain Mountain View", ["caltrain mountain view", "mountain view caltrain"], "sf_peninsula", 37.3946, -122.0763, "Caltrain"),
  a("Meta (Menlo Park)", ["meta", "facebook", "meta hq", "meta menlo park"], "sf_peninsula", 37.4848, -122.1484, "Meta"),
  a("Google (Mountain View)", ["google", "googleplex", "google mountain view"], "sf_peninsula", 37.422, -122.0841, "Google"),
  a("SFO", ["sfo", "san francisco airport", "sf airport"], "sf_peninsula", 37.6213, -122.379),
  a("Downtown San Francisco", ["downtown sf", "downtown san francisco", "salesforce tower", "fidi", "financial district"], "sf_peninsula", 37.7897, -122.3972, "Downtown SF"),
  a("Oracle (Redwood Shores)", ["oracle", "redwood shores"], "sf_peninsula", 37.5299, -122.2655, "Oracle"),
  a("Apple Park (Cupertino)", ["apple park", "apple", "apple cupertino", "apple hq", "infinite loop"], "south_bay", 37.3349, -122.009, "Apple Park"),
  a("De Anza College", ["de anza", "de anza college"], "south_bay", 37.3196, -122.0451, "De Anza"),
  a("Caltrain Sunnyvale", ["caltrain sunnyvale", "sunnyvale caltrain", "sunnyvale station"], "south_bay", 37.3784, -122.0308, "Caltrain"),
  a("NVIDIA (Santa Clara)", ["nvidia", "nvidia hq"], "south_bay", 37.3708, -121.9637, "NVIDIA"),
  a("Downtown San Jose", ["downtown sj", "san jose downtown", "diridon", "san jose diridon"], "south_bay", 37.3337, -121.8907, "Downtown SJ"),
  a("San Jose airport (SJC)", ["sjc", "san jose airport", "mineta airport"], "south_bay", 37.3639, -121.9289, "SJC"),
];

/**
 * Alameda and Contra Costa County places. A fetch radius around the Peninsula
 * crosses the bay and reaches them; a Peninsula search leaves them out, and
 * naming one (Oakland, Fremont) searches it by itself.
 */
export const EAST_BAY: ReadonlySet<string> = new Set([
  "Alameda", "Albany", "Ashland", "Berkeley", "Castro Valley", "Cherryland", "Dublin", "Emeryville", "Fairview", "Fremont",
  "Hayward", "Livermore", "Newark", "Oakland", "Piedmont", "Pleasanton", "San Leandro", "San Lorenzo", "Sunol", "Union City",
  "Antioch", "Concord", "Danville", "El Cerrito", "Lafayette", "Martinez", "Moraga", "Orinda", "Pinole", "Pittsburg",
  "Pleasant Hill", "Richmond", "San Pablo", "San Ramon", "Walnut Creek",
]);

/**
 * Santa Clara County cities south and east of Mountain View and Los Altos. A
 * listing here is filed under the South Bay whichever fetch found it, so a
 * Peninsula search leaves them out and the Peninsula fetch's southern edge
 * and the South Bay fetch never count one home twice.
 */
export const SOUTH_BAY: ReadonlySet<string> = new Set([
  "Cupertino", "Sunnyvale", "Santa Clara", "San Jose", "Campbell", "Saratoga", "Los Gatos", "Monte Sereno", "Milpitas",
]);

/** The covered area a fetched listing belongs to: the South Bay by city, otherwise the area the fetch was for. */
export function metroFor(city: string, fetched: MetroId): MetroId {
  if (SOUTH_BAY.has(city)) return "south_bay";
  return fetched === "south_bay" ? "sf_peninsula" : fetched;
}

export function normalizePlace(s: string): string {
  return s
    .toLowerCase()
    .replace(/[.]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function findAnchor(text: string): Anchor | undefined {
  const q = normalizePlace(text).replace(/^(near|by|close to|around)\s+/, "");
  return ANCHORS.find((x) => normalizePlace(x.name) === q || x.aliases.includes(q));
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}
