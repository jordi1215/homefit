import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { HARD_CAP, plan, rebuild, reserveCall, run } from "../../scripts/fetch-rentcast.js";
import { searchHomes } from "../../src/core/search.js";
import { getHome } from "../../src/core/home.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createServer } from "../../src/server/mcp.js";
import { toListing, type RentCastListing } from "../../src/data/rentcast.js";
import { DEMO_FALLBACK_LABEL, DEMO_LABEL, SnapshotSource, loadSource, withoutBuildingDuplicates, withPriceChecks, withSizeChecks } from "../../src/data/source.js";

const AS_OF = "2026-12-11";
const raw = (over: Partial<RentCastListing> = {}): RentCastListing => ({
  id: "1100-Kinney-Ave,-Austin,-TX-78704",
  formattedAddress: "1100 Kinney Ave, Austin, TX 78704",
  addressLine1: "1100 Kinney Ave",
  city: "Austin",
  state: "TX",
  zipCode: "78704",
  latitude: 30.2588,
  longitude: -97.769,
  propertyType: "Single Family",
  bedrooms: 3,
  bathrooms: 2,
  squareFootage: 1500,
  yearBuilt: 1962,
  status: "Active",
  price: 3200,
  daysOnMarket: 9,
  lastSeenDate: "2026-12-10T08:00:00.000Z",
  ...over,
});
const tmp = () => mkdtempSync(join(tmpdir(), "homefit-rc-"));
/** A different listing for each call, named after the call's URL, so no two calls return one home. */
const perCall = (over: Partial<RentCastListing> = {}) =>
  vi.fn().mockImplementation(async (url: string) => new Response(JSON.stringify([raw({ id: `home-${url}`, ...over })])));

describe("withoutBuildingDuplicates", () => {
  it("drops the building's listing when its unit is listed at the same price, and keeps two units", () => {
    const rent = (id: string, line2?: string, price = 1095) => toListing(raw({ id, addressLine1: "1914 Hearthside Dr", addressLine2: line2, price }), { mode: "rent", metro: "austin", asOf: AS_OF })!;
    const kept = withoutBuildingDuplicates([rent("bldg"), rent("101", "Apt 101"), rent("102", "Apt 102"), rent("other", undefined, 1200)]);
    expect(kept.map((l) => l.id)).toEqual(["rc:101", "rc:102", "rc:other"]);
  });
});

describe("withPriceChecks", () => {
  it("flags a sale far under its metro's median price per square foot, and leaves the rest alone", () => {
    const buy = (id: string, price: number) => toListing(raw({ id, price, squareFootage: 2000 }), { mode: "buy", metro: "austin", asOf: AS_OF })!;
    const checked = withPriceChecks([buy("a", 600_000), buy("b", 700_000), buy("c", 650_000), buy("share", 32_000)]);
    expect(checked.filter((l) => l.priceCheck).map((l) => l.id)).toEqual(["rc:share"]);
    expect(checked.find((l) => l.id === "rc:share")!.priceCheck).toBe("$16/sq ft against about $325 for homes for sale nearby: check it's a whole home, not a share or a lot");
  });

  it("flags a rental priced like one room, by rent per bedroom", () => {
    const rent = (id: string, price: number, bedrooms: number) => toListing(raw({ id, price, bedrooms }), { mode: "rent", metro: "austin", asOf: AS_OF })!;
    const checked = withPriceChecks([rent("a", 1800, 2), rent("b", 2700, 3), rent("c", 1000, 1), rent("room", 1200, 6)]);
    expect(checked.filter((l) => l.priceCheck).map((l) => l.id)).toEqual(["rc:room"]);
    expect(checked.find((l) => l.id === "rc:room")!.priceCheck).toBe("$200 a bedroom against about $900 for rentals nearby: check it's the whole home, not one room");
  });
});

describe("withSizeChecks", () => {
  const rent = (id: string, price: number, squareFootage: number) => toListing(raw({ id, price, bedrooms: 2, squareFootage }), { mode: "rent", metro: "austin", asOf: AS_OF })!;

  it("drops a rental's size when its rent per square foot can't be right, and says what was listed", () => {
    // The Cupertino case from the second fetch: $2,800 for 2 beds listed as 6,616 sq ft.
    const checked = withSizeChecks([rent("a", 2800, 1000), rent("b", 3000, 1100), rent("c", 2600, 950), rent("lot", 2800, 6616)]);
    expect(checked.filter((l) => l.sizeCheck).map((l) => l.id)).toEqual(["rc:lot"]);
    const lot = checked.find((l) => l.id === "rc:lot")!;
    expect(lot.sqft).toBeUndefined();
    expect(lot.sizeCheck).toBe("Listed as 6,616 sq ft at $0.42/sq ft, against about $2.74 for rentals nearby: the size or the rent is likely wrong, so check both");
    expect(checked.find((l) => l.id === "rc:a")!.sqft).toBe(1000);
  });

  it("leaves sales alone, since their price check already reads per square foot", () => {
    const buy = toListing(raw({ id: "big", price: 900_000, squareFootage: 9000 }), { mode: "buy", metro: "austin", asOf: AS_OF })!;
    expect(withSizeChecks([rent("a", 2800, 1000), buy])[1]).toBe(buy);
  });

  it("puts the note on the card and keeps the bad size out of a sq ft match", () => {
    const listings = [rent("a", 2800, 1000), rent("b", 3000, 1100), rent("c", 2600, 950), rent("lot", 2800, 6616)];
    const source = new SnapshotSource("rentcast", { asOf: AS_OF, listings });
    const r = searchHomes({ mode: "rent", place: "Austin, TX", sqft_min: 3000 }, source);
    if (!r.ok) throw new Error(r.message);
    // Only the lot "passes" 3,000+, and only as size not stated, never as 6,616 sq ft.
    expect(r.output.homes.map((h) => h.id)).toEqual(["rc:lot"]);
    const lot = r.output.homes[0];
    expect(lot?.sqft).toBeUndefined();
    expect(lot?.watch_out).toContain("Listed as 6,616 sq ft at $0.42/sq ft, against about $2.74 for rentals nearby: the size or the rent is likely wrong, so check both");
  });
});

describe("toListing", () => {
  it("maps the fields a card shows, files it under the nearest covered neighborhood, and drops the rest", () => {
    const l = toListing({ ...raw(), listingAgent: { email: "a@b.c" } } as RentCastListing, { mode: "rent", metro: "austin", asOf: AS_OF })!;
    expect(l).toMatchObject({ id: "rc:1100-Kinney-Ave,-Austin,-TX-78704", address: "1100 Kinney Ave", neighborhood: "Zilker", city: "Austin", zip: "78704", propertyType: "house", price: 3200, beds: 3, baths: 2, sqft: 1500, yearBuilt: 1962, daysOnMarket: 9, lastSeenDate: "2026-12-10" });
    expect(l.source).toEqual({ name: "RentCast API", kind: "rentcast", asOf: AS_OF });
    expect(JSON.stringify(l)).not.toContain("a@b.c");
  });

  it("keeps the unit in the address, so two units in one building don't read as one home", () => {
    const l = toListing(raw({ id: "1914-Hearthside-Dr,-Apt-101,-Austin,-TX-78757", addressLine1: "1914 Hearthside Dr", addressLine2: "Apt 101" }), { mode: "rent", metro: "austin", asOf: AS_OF })!;
    expect(l.address).toBe("1914 Hearthside Dr Apt 101");
  });

  it("leaves a year built RentCast omits unknown, and reads a missing days on market as 0", () => {
    const l = toListing(raw({ yearBuilt: undefined, squareFootage: undefined, daysOnMarket: undefined }), { mode: "buy", metro: "austin", asOf: AS_OF })!;
    // year_built_min keeps a home with no year, marked not stated; days_on_market_min has no such
    // room, because a listing carries one number, so 0 leaves it out of a "sitting 60+ days" search.
    expect(l.yearBuilt).toBeUndefined();
    expect(l.sqft).toBeUndefined();
    expect(l.daysOnMarket).toBe(0);
  });

  it("leaves pets, yard, laundry and garage unknown, because RentCast doesn't state them", () => {
    expect(toListing(raw(), { mode: "rent", metro: "austin", asOf: AS_OF })!.tags).toEqual({});
    expect(toListing(raw(), { mode: "rent", metro: "austin", asOf: AS_OF })!.flood).toEqual({ status: "not_in_listing" });
  });

  it("reads an HOA fee as 'has an HOA', and a missing fee as unknown, never 'no HOA'", () => {
    const withFee = toListing(raw({ hoa: { fee: 250 } }), { mode: "buy", metro: "austin", asOf: AS_OF })!;
    expect(withFee.hoaMonthly).toBe(250);
    expect(withFee.tags.no_hoa).toMatchObject({ status: "ok", value: false });
    expect(toListing(raw(), { mode: "buy", metro: "austin", asOf: AS_OF })!.tags.no_hoa).toBeUndefined();
  });

  it("cleans a city RentCast tagged, and files it in the right area", () => {
    const l = toListing(raw({ city: "Losgatos_1", state: "CA", zipCode: "95032", latitude: 37.2597, longitude: -121.9661 }), { mode: "buy", metro: "sf_peninsula", asOf: AS_OF })!;
    expect([l.city, l.metro, l.neighborhood]).toEqual(["Los Gatos", "south_bay", "Los Gatos"]);
  });

  it("files a listing away from every covered neighborhood under its city", () => {
    expect(toListing(raw({ city: "Cedar Park", latitude: 30.5052, longitude: -97.8203 }), { mode: "rent", metro: "austin", asOf: AS_OF })!.neighborhood).toBe("Cedar Park");
  });

  it("skips listings a card can't show: no location, no price, land or manufactured", () => {
    for (const bad of [{ latitude: undefined }, { price: 0 }, { propertyType: "Land" }, { propertyType: "Manufactured" }, { bedrooms: undefined }]) {
      expect(toListing(raw(bad as Partial<RentCastListing>), { mode: "rent", metro: "austin", asOf: AS_OF })).toBeUndefined();
    }
  });
});

describe("the fetch script's call cap", () => {
  it("plans seven calls, rent and sale in three areas and one more Peninsula sale, under the cap", () => {
    expect(plan()).toHaveLength(7);
    expect(new Set(plan().map((q) => q.name)).size).toBe(7);
    expect(new Set(plan().map((q) => q.metro))).toEqual(new Set(["austin", "sf_peninsula", "south_bay"]));
    expect(plan().length).toBeLessThanOrEqual(HARD_CAP);
  });

  it(`counts every attempt and refuses the ${HARD_CAP + 1}th`, () => {
    const file = join(tmp(), "usage.json");
    for (let i = 1; i <= HARD_CAP; i++) expect(reserveCall(file)).toBe(i);
    expect(() => reserveCall(file)).toThrow(/cap of 10/);
    expect(JSON.parse(readFileSync(file, "utf8"))).toEqual({ attempts: HARD_CAP });
  });

  const opts = (dir: string, fetchImpl: typeof fetch, over = {}) => ({
    apiKey: "test-key",
    dryRun: false,
    fetch: fetchImpl,
    usageFile: join(dir, "usage.json"),
    rawDir: join(dir, "raw"),
    snapshotFile: join(dir, "snapshot.json"),
    asOf: AS_OF,
    log: () => {},
    ...over,
  });

  it("makes no call on a dry run, and needs no key for it", async () => {
    const dir = tmp();
    const f = vi.fn();
    await run(opts(dir, f as unknown as typeof fetch, { dryRun: true, apiKey: undefined }));
    expect(f).not.toHaveBeenCalled();
    expect(existsSync(join(dir, "usage.json"))).toBe(false);
  });

  it("refuses to run without a key in the environment", async () => {
    await expect(run(opts(tmp(), vi.fn() as unknown as typeof fetch, { apiKey: undefined }))).rejects.toThrow(/RENTCAST_API_KEY/);
  });

  it("counts a failed call too, and stops without retrying", async () => {
    const dir = tmp();
    const f = vi.fn().mockRejectedValue(new Error("timeout"));
    await expect(run(opts(dir, f))).rejects.toThrow("timeout");
    expect(f).toHaveBeenCalledTimes(1);
    expect(JSON.parse(readFileSync(join(dir, "usage.json"), "utf8"))).toEqual({ attempts: 1 });
  });

  it("stops at the cap even across runs", async () => {
    const dir = tmp();
    writeFileSync(join(dir, "usage.json"), JSON.stringify({ attempts: HARD_CAP - 1 }));
    const f = vi.fn().mockResolvedValue(new Response(JSON.stringify([raw()])));
    await expect(run(opts(dir, f))).rejects.toThrow(/cap/);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("sends the key only as a header, writes raw responses aside, and a trimmed snapshot the server can load", async () => {
    const dir = tmp();
    const f = vi.fn().mockImplementation(async (url: string) => new Response(JSON.stringify([raw({ id: url }), raw({ id: "x", propertyType: "Land" })])));
    const snap = (await run(opts(dir, f)))!;
    expect(f).toHaveBeenCalledTimes(7);
    for (const [url, init] of f.mock.calls) {
      expect(url).not.toContain("test-key");
      expect((init as RequestInit).headers).toMatchObject({ "X-Api-Key": "test-key" });
    }
    expect(readdirSync(join(dir, "raw"))).toHaveLength(7);
    expect(snap.listings).toHaveLength(7);
    const source = loadSource(new URL(`file://${join(dir, "snapshot.json")}`));
    expect(source.kind).toBe("rentcast");
    expect(source.asOf).toBe(AS_OF);
  });

  it("rebuilds the snapshot from the raw responses with no key and no call, keeping the fetch date", async () => {
    const dir = tmp();
    const f = perCall({ addressLine2: "Apt 2" });
    await run(opts(dir, f));
    const usage = readFileSync(join(dir, "usage.json"), "utf8");
    const snap = rebuild({ rawDir: join(dir, "raw"), snapshotFile: join(dir, "snapshot.json"), log: () => {} });
    expect(snap.asOf).toBe(AS_OF);
    expect(snap.listings).toHaveLength(7);
    expect(snap.listings[0]!.address).toBe("1100 Kinney Ave Apt 2");
    expect(f).toHaveBeenCalledTimes(7);
    expect(readFileSync(join(dir, "usage.json"), "utf8")).toBe(usage);
  });

  it("calls only for the area not yet saved, and keeps the older fetch date", async () => {
    const dir = tmp();
    await run(opts(dir, perCall()));
    for (const mode of ["buy", "rent"]) rmSync(join(dir, "raw", `south_bay-${mode}.json`));
    const f = perCall();
    const snap = (await run(opts(dir, f, { asOf: "2026-12-20" })))!;
    expect(f.mock.calls.map(([url]) => url as string).every((u) => u.includes("latitude=37.323"))).toBe(true);
    expect(f).toHaveBeenCalledTimes(2);
    expect(JSON.parse(readFileSync(join(dir, "usage.json"), "utf8"))).toEqual({ attempts: 9 });
    expect(snap.asOf).toBe(AS_OF);
    expect(snap.listings).toHaveLength(7);
    await expect(run(opts(dir, perCall()))).rejects.toThrow(/--from-raw/);
  });

  it("files a home both radii found once, under the South Bay by its city", async () => {
    const dir = tmp();
    const cupertino = raw({ id: "same-home", city: "Cupertino", zipCode: "95014", latitude: 37.3231, longitude: -122.0325 });
    const f = vi.fn().mockImplementation(async (url: string) =>
      new Response(JSON.stringify(url.includes("latitude=30.3") ? [raw({ id: url })] : [cupertino])),
    );
    const snap = (await run(opts(dir, f)))!;
    const homes = snap.listings.filter((l) => l.id === "rc:same-home");
    expect(homes.map((l) => [l.mode, l.metro, l.neighborhood])).toEqual([
      ["buy", "south_bay", "Cupertino"],
      ["rent", "south_bay", "Cupertino"],
    ]);
  });
});

/** loadSource writes a line to stderr when it falls back; keep the run quiet and assert on it. */
function withQuietErrors<T>(run: () => T, into: unknown[][] = []): T {
  const real = console.error;
  console.error = (...args: unknown[]) => void into.push(args);
  try {
    return run();
  } finally {
    console.error = real;
  }
}

describe("serving a snapshot", () => {
  it("falls back to the labeled demo data when there is no snapshot", () => {
    const s = loadSource(new URL(`file://${join(tmp(), "missing.json")}`));
    expect(s.kind).toBe("demo");
    expect(s.all().length).toBeGreaterThan(100);
  });

  it("falls back to demo data when the snapshot is empty, and still calls it plain demo data", () => {
    const file = join(tmp(), "empty.json");
    writeFileSync(file, JSON.stringify({ notice: "", asOf: AS_OF, listings: [] }));
    const s = withQuietErrors(() => loadSource(new URL(`file://${file}`)));
    expect(s.kind).toBe("demo");
    expect(s.label).toBe(DEMO_LABEL);
  });

  /**
   * loadSource runs once at import, so a throw here is a dead function: the
   * host would see no tools at all rather than a search over demo data.
   */
  for (const [name, body] of [
    ["truncated", '{"asOf":"2026-12-09","listings":[{"id":"a"'],
    ["not JSON at all", "<html>502 Bad Gateway</html>"],
    ["empty", ""],
    ["the wrong shape", '{"asOf":"2026-12-09","listings":"nope"}'],
    ["missing its date", '{"listings":[{"id":"a"}]}'],
  ] as const) {
    it(`serves demo data, and says so in the label, when the snapshot is ${name}`, () => {
      const file = join(tmp(), "broken.json");
      writeFileSync(file, body);
      const warnings: unknown[][] = [];
      const s = withQuietErrors(() => loadSource(new URL(`file://${file}`)), warnings);

      expect(s.kind).toBe("demo");
      expect(s.all().length).toBeGreaterThan(100);
      expect(s.label).toBe(DEMO_FALLBACK_LABEL);
      expect(s.label).toMatch(/unreadable/);
      expect(String(warnings[0]?.[0])).toMatch(/could not be read; using demo data/);

      // What a user is told: the search works, and the label does not claim real listings.
      const r = searchHomes({ mode: "rent", place: "Austin, TX" }, s);
      expect(r.ok && r.output.data).toEqual({ kind: "demo", asOf: s.asOf, label: DEMO_FALLBACK_LABEL });
    });
  }

  it("searches RentCast listings like any other, credits the source, and never calls them demo data", () => {
    const listings = [raw(), raw({ id: "b", latitude: 30.2475, longitude: -97.7435, price: 2400, bedrooms: 2 })].map((r) => toListing(r, { mode: "rent", metro: "austin", asOf: AS_OF })!);
    const source = new SnapshotSource("rentcast", { asOf: AS_OF, listings });
    const r = searchHomes({ mode: "rent", place: "Austin, TX", beds_min: 2, must_have: ["fenced_yard"] }, source);
    if (!r.ok) throw new Error(r.message);
    expect(r.output.data).toEqual({ kind: "rentcast", asOf: AS_OF, label: `RentCast listings as of Dec 11, 2026` });
    // Nothing states a yard, so nothing is excluded for it and nothing claims one.
    expect(r.output.total_matches).toBe(2);
    for (const h of r.output.homes) expect(h.matched.find((c) => c.field === "must_have:fenced_yard")?.status).not.toBe("met");
    const home = getHome(listings[0]!.id, source);
    expect(home.ok && home.output.data.label).toBe("RentCast listings as of Dec 11, 2026");
  });

  it("tells the model the listings are real and dated, in the tool description and every tool's text", async () => {
    const listings = [raw(), raw({ id: "b", latitude: 30.2475, longitude: -97.7435, price: 2400, bedrooms: 2 })].map((r) => toListing(r, { mode: "rent", metro: "austin", asOf: AS_OF })!);
    const server = createServer(new SnapshotSource("rentcast", { asOf: AS_OF, listings }), () => {});
    const client = new Client({ name: "t", version: "1" });
    const [a, b] = InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(a), client.connect(b)]);
    const text = async (name: string, args: Record<string, unknown>) => ((await client.callTool({ name, arguments: args })).content as { text: string }[])[0]!.text;
    try {
      const { tools } = await client.listTools();
      const search = tools.find((t) => t.name === "search_homes")!.description!;
      expect(search).toContain("real listings from a snapshot taken Dec 11, 2026");
      expect(search).not.toContain("DEMO DATA");
      const said = [
        await text("search_homes", { mode: "rent", place: "Austin, TX" }),
        await text("get_home", { id: listings[0]!.id }),
        await text("compare_homes", { ids: listings.map((l) => l.id) }),
      ];
      for (const t of said) expect(t).not.toContain("DEMO DATA");
      expect(said[0]).toContain("(real listings, a RentCast snapshot as of Dec 11, 2026, not live)");
      expect(said[1]).toContain("(RentCast listings as of Dec 11, 2026: check price and availability with the listing)");
      expect(said[2]).toContain("(real listings, a RentCast snapshot as of Dec 11, 2026, not live)");
    } finally {
      await client.close();
    }
  });

  it("keeps RentCast out of the server: no API host or key header in runtime code", () => {
    const files = ["src/data/source.ts", "src/data/rentcast.ts", "src/core/search.ts", "src/core/home.ts", "src/server/mcp.ts", "api/mcp.ts"];
    for (const f of files) {
      const text = readFileSync(f, "utf8");
      expect(text, f).not.toContain("api.rentcast.io");
      expect(text, f).not.toMatch(/x-api-key/i);
    }
  });
});
