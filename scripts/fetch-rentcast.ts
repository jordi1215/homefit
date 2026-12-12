/**
 * One-time RentCast snapshot for homefit. Run it on your own machine, never on Vercel.
 *
 *   RENTCAST_API_KEY=... npx tsx scripts/fetch-rentcast.ts --dry-run   # print the plan, no calls
 *   RENTCAST_API_KEY=... npx tsx scripts/fetch-rentcast.ts             # only the calls not yet saved
 *   npx tsx scripts/fetch-rentcast.ts --from-raw                       # no key, no calls
 *
 * A call whose response is already in data/raw/ is not made again, so adding
 * an area costs only that area's calls. --from-raw rebuilds the snapshot from the responses already in data/raw/, so a
 * change to how listings are read (a field kept, a duplicate dropped) costs no call.
 *
 * - The key comes only from the RENTCAST_API_KEY environment variable.
 * - A lifetime cap of 10 call attempts, a constant in code. Each attempt is counted
 *   in .rentcast-usage.json (gitignored, never reset) before the request goes out,
 *   so a timeout that RentCast still billed is counted too. No retries, no paging.
 * - Raw responses go to data/raw/ (gitignored). The server reads only the trimmed
 *   data/rentcast-snapshot.json, which keeps the fields a card shows and drops agent contacts.
 * - Each call returns up to 500 listings, newest seen first: a sample, not the whole metro.
 *
 * Afterwards, delete or regenerate the key in RentCast's dashboard so nothing can bill it.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { toListing, type ListingSnapshot, type RentCastListing } from "../src/data/rentcast.js";
import type { Listing, MetroId, Mode } from "../src/types.js";

export const HARD_CAP = 10;
const BASE = "https://api.rentcast.io/v1";
const ROOT = fileURLToPath(new URL("..", import.meta.url));

export interface Query {
  metro: MetroId;
  mode: Mode;
  url: string;
  /** Where its response is saved in data/raw/, without the extension. */
  name: string;
}

/**
 * Seven calls: sale and rent in three areas, plus one more sale call on the
 * Peninsula. A radius around one center covers each area.
 *
 * - The South Bay pair centers on Cupertino.
 * - The first Peninsula sale call, 20 miles around San Carlos, came back filled
 *   with East Bay homes (Oakland alone 172 of them) and no sale in San Mateo,
 *   Redwood City or Burlingame. The extra one asks 10 miles around Redwood City,
 *   which stays west of the bay.
 *
 * Where radii overlap, `metroFor` files each listing by city and `assemble` keeps one copy.
 */
export function plan(): Query[] {
  const centers: { name?: string; metro: MetroId; lat: number; lng: number; radiusMi: number; modes?: Mode[] }[] = [
    { metro: "austin", lat: 30.3, lng: -97.72, radiusMi: 20 },
    { metro: "sf_peninsula", lat: 37.53, lng: -122.27, radiusMi: 20 },
    { metro: "south_bay", lat: 37.323, lng: -122.032, radiusMi: 10 },
    { name: "sf_peninsula-core", metro: "sf_peninsula", lat: 37.485, lng: -122.236, radiusMi: 10, modes: ["buy"] },
  ];
  return centers.flatMap(({ name, metro, lat, lng, radiusMi, modes = ["buy", "rent"] }) =>
    modes.map((mode) => {
      const path = mode === "buy" ? "listings/sale" : "listings/rental/long-term";
      const q = new URLSearchParams({ latitude: String(lat), longitude: String(lng), radius: String(radiusMi), status: "Active", limit: "500" });
      return { metro, mode, url: `${BASE}/${path}?${q}`, name: `${name ?? metro}-${mode}` };
    }),
  );
}

/** Counts an attempt against the lifetime cap, or throws once the cap is reached. */
export function reserveCall(usageFile: string): number {
  const used = existsSync(usageFile) ? (JSON.parse(readFileSync(usageFile, "utf8")) as { attempts: number }).attempts : 0;
  if (used >= HARD_CAP) throw new Error(`RentCast cap of ${HARD_CAP} call attempts reached (${usageFile}). Refusing to call again.`);
  writeFileSync(usageFile, JSON.stringify({ attempts: used + 1 }));
  return used + 1;
}

export interface RunOptions {
  apiKey: string | undefined;
  dryRun: boolean;
  fetch: typeof fetch;
  usageFile: string;
  rawDir: string;
  snapshotFile: string;
  asOf: string;
  log: (line: string) => void;
}

export async function run(o: RunOptions): Promise<ListingSnapshot | undefined> {
  const queries = plan();
  const saved = queries.filter((q) => existsSync(rawFile(o.rawDir, q)));
  const missing = queries.filter((q) => !saved.includes(q));
  if (o.dryRun) {
    for (const q of saved) o.log(`already saved, no call: ${q.mode} ${q.metro}`);
    for (const q of missing) o.log(`would call: ${q.url}`);
    return undefined;
  }
  if (!missing.length) throw new Error("Every response is already in data/raw/. Run with --from-raw to rebuild; nothing to call.");
  if (!o.apiKey) throw new Error("Set RENTCAST_API_KEY in the environment. The key is never read from a file in the repo.");
  if (missing.length > HARD_CAP) throw new Error("The plan has more calls than the cap allows.");

  mkdirSync(o.rawDir, { recursive: true });
  for (const q of missing) {
    const n = reserveCall(o.usageFile);
    o.log(`call ${n} of ${HARD_CAP}: ${q.mode} ${q.metro}`);
    const res = await o.fetch(q.url, { headers: { "X-Api-Key": o.apiKey, accept: "application/json" } });
    if (!res.ok) throw new Error(`RentCast answered ${res.status} for ${q.mode} ${q.metro}. Stopping; no retry.`);
    const body = (await res.json()) as RentCastListing[];
    writeFileSync(rawFile(o.rawDir, q), JSON.stringify(body));
  }
  for (const q of saved) o.log(`reused saved response: ${q.mode} ${q.metro}`);

  // Saved responses are older than today's, so the snapshot keeps the oldest fetch date.
  const before = saved.length && existsSync(o.snapshotFile) ? (JSON.parse(readFileSync(o.snapshotFile, "utf8")) as ListingSnapshot).asOf : undefined;
  const asOf = before && before < o.asOf ? before : o.asOf;
  return write({ ...o, asOf }, assemble(o.rawDir, asOf, o.log));
}

function rawFile(rawDir: string, q: Query): string {
  return `${rawDir}/${q.name}.json`;
}

/**
 * Every saved response as listings, each home once: the Peninsula and South Bay
 * radii overlap, and the first fetch to find a listing keeps it.
 */
export function assemble(rawDir: string, asOf: string, log: (line: string) => void): Listing[] {
  const seen = new Set<string>();
  const listings: Listing[] = [];
  for (const q of plan()) {
    const file = rawFile(rawDir, q);
    if (!existsSync(file)) throw new Error(`Missing ${file}. Building the snapshot needs every raw response; run the fetch for the missing ones.`);
    const body = JSON.parse(readFileSync(file, "utf8")) as RentCastListing[];
    const mapped = body.map((r) => toListing(r, { mode: q.mode, metro: q.metro, asOf })).filter((l): l is Listing => !!l);
    // RentCast ids are addresses, so a home listed for sale and for rent shares one: key on both.
    const fresh = mapped.filter((l) => !seen.has(`${l.mode}|${l.id}`));
    for (const l of fresh) seen.add(`${l.mode}|${l.id}`);
    log(`${q.name}: ${body.length} listings, ${mapped.length} kept, ${mapped.length - fresh.length} already found by an earlier call`);
    listings.push(...fresh);
  }
  return listings;
}

function write(o: Pick<RunOptions, "snapshotFile" | "asOf" | "log">, listings: Listing[]): ListingSnapshot {
  const snapshot: ListingSnapshot = {
    notice: `Real listings via RentCast API, fetched ${o.asOf}. A sample of the most recently seen listings in each metro, not every listing.`,
    asOf: o.asOf,
    listings,
  };
  mkdirSync(dirname(o.snapshotFile), { recursive: true });
  writeFileSync(o.snapshotFile, JSON.stringify(snapshot, null, 1));
  o.log(`wrote ${listings.length} listings to ${o.snapshotFile}`);
  return snapshot;
}

/**
 * The snapshot again from the saved raw responses: no key, no call, nothing
 * counted against the cap. The date stays the day the responses were fetched,
 * read from the snapshot it replaces.
 */
export function rebuild(o: Pick<RunOptions, "rawDir" | "snapshotFile" | "log">): ListingSnapshot {
  if (!existsSync(o.snapshotFile)) throw new Error(`No ${o.snapshotFile} to take the fetch date from.`);
  const { asOf } = JSON.parse(readFileSync(o.snapshotFile, "utf8")) as ListingSnapshot;
  return write({ ...o, asOf }, assemble(o.rawDir, asOf, o.log));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1] && process.argv.includes("--from-raw")) {
  try {
    rebuild({ rawDir: `${ROOT}data/raw`, snapshotFile: `${ROOT}data/rentcast-snapshot.json`, log: console.log });
  } catch (e) {
    console.error((e as Error).message);
    process.exit(1);
  }
} else if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  run({
    apiKey: process.env.RENTCAST_API_KEY,
    dryRun: process.argv.includes("--dry-run"),
    fetch,
    usageFile: `${ROOT}.rentcast-usage.json`,
    rawDir: `${ROOT}data/raw`,
    snapshotFile: `${ROOT}data/rentcast-snapshot.json`,
    asOf: new Date().toISOString().slice(0, 10),
    log: console.log,
  }).catch((e: Error) => {
    console.error(e.message);
    process.exit(1);
  });
}
