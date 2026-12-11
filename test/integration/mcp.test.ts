/**
 * Protocol end to end: the real HTTP server on a random port, the real MCP
 * client from the SDK, Streamable HTTP in between.
 */
import { readFileSync } from "node:fs";
import { createServer as createHttpServer } from "node:http";
import type { AddressInfo } from "node:net";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { compareOutputSchema, detailOutputSchema, searchOutputSchema } from "../../src/core/schemas.js";
import { defaultSource } from "../../src/data/source.js";
import { startServer } from "../../src/server/dev.js";
import healthHandler from "../../api/health.js";
import iconHandler from "../../api/icon.js";
import pkg from "../../package.json" with { type: "json" };

let server: Awaited<ReturnType<typeof startServer>>;
let client: Client;

/**
 * The server writes one JSON telemetry line per tool call to stdout. Collect
 * them here rather than let them through: the run stays quiet, and the lines
 * are the real production output, not an injected test sink.
 */
const stdout: string[] = [];
let realLog: typeof console.log;

const DEMO_QUERY = {
  mode: "rent",
  place: "Austin, TX",
  max_price: 2600,
  beds_min: 2,
  pets: ["dog"],
  must_have: ["in_unit_laundry"],
  nice_to_have: ["fenced_yard"],
  other_requests: ["safe neighborhood", "lots of natural light"],
};

beforeAll(async () => {
  realLog = console.log;
  console.log = (...args: unknown[]) => void stdout.push(args.map(String).join(" "));
  server = await startServer(0);
  client = new Client({ name: "homefit-test", version: "1.0.0" });
  await client.connect(new StreamableHTTPClientTransport(new URL(server.url)));
});

afterAll(async () => {
  await client?.close();
  await server?.close();
  console.log = realLog;
});

describe("initialize", () => {
  it("names the server and gives it an icon at a URL the Vercel deployment serves as a PNG", async () => {
    const info = client.getServerVersion()!;
    expect(info).toMatchObject({ name: "homefit", title: "HomeFit" });
    expect(info.icons).toEqual([{ src: "https://homefit-theta.vercel.app/icon.png", mimeType: "image/png", sizes: ["128x128"] }]);

    // vercel.json sends the icon's path to api/icon.ts.
    const vercel = JSON.parse(readFileSync(new URL("../../vercel.json", import.meta.url), "utf8")) as { rewrites: { source: string; destination: string }[] };
    const path = new URL(info.icons![0]!.src).pathname;
    expect(vercel.rewrites).toContainEqual({ source: path, destination: "/api/icon" });

    const http = createHttpServer(iconHandler);
    await new Promise<void>((resolve) => http.listen(0, "127.0.0.1", resolve));
    try {
      const res = await fetch(`http://127.0.0.1:${(http.address() as AddressInfo).port}${path}`);
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toBe("image/png");
      const png = Buffer.from(await res.arrayBuffer());
      expect(png.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
      // IHDR width and height.
      expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([128, 128]);
      expect(png.length).toBeLessThan(8 * 1024);
    } finally {
      await new Promise<void>((resolve) => http.close(() => resolve()));
    }
  });
});

describe("tools/list", () => {
  it("lists the four read-only tools with explicit hints", async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(["compare_homes", "estimate_monthly_cost", "get_home", "search_homes"]);
    for (const t of tools) {
      expect(t.annotations, t.name).toMatchObject({ readOnlyHint: true, destructiveHint: false, openWorldHint: false });
      expect(t.description!.length).toBeGreaterThan(40);
      expect(t.outputSchema, t.name).toBeDefined();
      // No input asks for credentials.
      const fields = JSON.stringify(t.inputSchema.properties ?? {});
      expect(fields).not.toMatch(/api[_-]?key|token|password|secret|credential/i);
    }
  });

  it("links the widget tools to the widget with _meta.ui.resourceUri", async () => {
    const { tools } = await client.listTools();
    const meta = Object.fromEntries(tools.map((t) => [t.name, (t._meta?.ui as { resourceUri?: string } | undefined)?.resourceUri]));
    expect(meta).toEqual({
      search_homes: "ui://homefit/app.html",
      get_home: "ui://homefit/app.html",
      compare_homes: "ui://homefit/app.html",
      estimate_monthly_cost: undefined,
    });
    // No legacy Apps SDK template key.
    for (const t of tools) expect(t._meta?.["openai/outputTemplate"], t.name).toBeUndefined();
  });
});

describe("resources", () => {
  it("serves the widget as an MCP Apps resource that loads nothing external", async () => {
    const { resources } = await client.listResources();
    expect(resources.map((r) => [r.uri, r.mimeType])).toEqual([["ui://homefit/app.html", "text/html;profile=mcp-app"]]);
    const { contents } = await client.readResource({ uri: "ui://homefit/app.html" });
    expect(contents).toHaveLength(1);
    const c = contents[0]! as { mimeType: string; text: string; _meta?: { ui?: Record<string, unknown> } };
    expect(c.mimeType).toBe("text/html;profile=mcp-app");
    expect(c.text).toMatch(/^<!doctype html>/i);
    expect(c.text).toContain("ui/initialize");
    // The bundle carries URL strings from library code (schema ids), but the
    // page itself loads nothing from another origin.
    expect(c.text).not.toMatch(/\b(src|href)\s*=\s*["']?(https?:)?\/\//i);
    expect(c.text).not.toMatch(/url\(\s*["']?(https?:)?\/\//i);
    expect(c.text).not.toMatch(/@import/i);
    expect(c._meta?.ui).toEqual({
      csp: { connectDomains: [], resourceDomains: [] },
      prefersBorder: true,
      preferredDisplayMode: "inline",
    });
  });
});

describe("tools/call", () => {
  it("search_homes returns valid structured content and text", async () => {
    const r = await client.callTool({ name: "search_homes", arguments: DEMO_QUERY });
    expect(r.isError).toBeFalsy();
    const out = searchOutputSchema.parse(r.structuredContent);
    expect(out.homes).toHaveLength(6);
    for (const h of out.homes) {
      expect(defaultSource.byId(h.id), h.id).toBeDefined();
      expect(h.matched.length, h.id).toBeGreaterThanOrEqual(2);
    }
    expect(out.data.kind).toBe("demo");
    // The published output schema describes the per-home match chips.
    const { tools } = await client.listTools();
    const schema = tools.find((t) => t.name === "search_homes")!.outputSchema as unknown as {
      properties: { homes: { items: { properties: Record<string, { items?: { properties?: Record<string, unknown> } }> } } };
    };
    expect(Object.keys(schema.properties.homes.items.properties.matched!.items!.properties!)).toEqual(["field", "label", "status"]);
    const text = (r.content as { type: string; text: string }[])[0]!.text;
    expect(text).toMatch(/DEMO DATA/);
    expect(text).toMatch(/Declined: safe neighborhood/);
  });

  it("search_homes carries near misses, a two-filter drop and their re-run args in its output schema", async () => {
    const { tools } = await client.listTools();
    const schema = tools.find((t) => t.name === "search_homes")!.outputSchema as unknown as {
      properties: Record<string, { items?: { properties?: Record<string, unknown> }; properties?: Record<string, unknown> }>;
      required: string[];
    };
    expect(schema.required).toContain("near_misses");
    expect(Object.keys(schema.properties.near_misses!.items!.properties!)).toEqual(expect.arrayContaining(["id", "address", "price", "matched", "misses"]));
    expect(Object.keys(schema.properties.relaxation!.properties!)).toEqual(["drop", "field", "also", "adds", "args"]);
    expect(Object.keys(schema.properties.nearby!.properties!)).toEqual(["place", "label", "matches", "args"]);
    // Where each commute limit points, so the widget's map can place it.
    expect(schema.required).toContain("commute_anchors");
    expect(Object.keys(schema.properties.commute_anchors!.items!.properties!)).toEqual(["name", "short", "lat", "lng"]);

    const query = { mode: "buy", place: "San Mateo", max_price: 1_600_000, beds_min: 3, commute: [{ to: "Stanford", max_minutes: 25 }] };
    const r = await client.callTool({ name: "search_homes", arguments: query });
    const out = searchOutputSchema.parse(r.structuredContent);
    expect(out.total_matches).toBe(0);
    expect(out.near_misses.map((h) => h.id)).toEqual(["sfp-buy-011", "sfp-buy-010"]);
    expect(out.near_misses[0]!.misses).toEqual([
      { field: "beds_min", label: "2 bd (you asked 3+)" },
      { field: "commute:Stanford", label: "~28 min to Stanford (limit 25)" },
    ]);
    expect(out.relaxation?.also?.field).toBe("commute:Stanford");
    expect(out.commute_anchors).toEqual([{ name: "Stanford University", short: "Stanford", lat: 37.4275, lng: -122.1697 }]);
    const text = (r.content as { type: string; text: string }[])[0]!.text;
    expect(text).toContain("Not matches, closest:");
  });

  it("search_homes reports unknown top-level keys in the receipt instead of dropping them", async () => {
    const r = await client.callTool({ name: "search_homes", arguments: { mode: "rent", place: "Zilker", criteria: { beds_min: 2 }, yard: true } });
    expect(r.isError).toBeFalsy();
    const out = searchOutputSchema.parse(r.structuredContent);
    expect(out.criteria.filter((c) => c.status === "unsupported").map((c) => c.field)).toEqual(["unknown:criteria", "unknown:yard"]);
    expect(out.echo).toEqual({ mode: "rent", place: "Zilker" });
    expect((r.content as { text: string }[])[0]!.text).toContain("Ignored, not search_homes fields: criteria; yard.");
  });

  it("is idempotent", async () => {
    const a = await client.callTool({ name: "search_homes", arguments: DEMO_QUERY });
    const b = await client.callTool({ name: "search_homes", arguments: DEMO_QUERY });
    expect(b).toEqual(a);
  });

  it("returns an error result, not an empty widget, for an uncovered place", async () => {
    const r = await client.callTool({ name: "search_homes", arguments: { mode: "buy", place: "Seattle, WA" } });
    expect(r.isError).toBe(true);
    expect((r.content as { text: string }[])[0]!.text).toMatch(/Covered areas/);
    expect(r.structuredContent).toBeUndefined();
  });

  it("rejects input outside the schema", async () => {
    const r = await client.callTool({ name: "search_homes", arguments: { mode: "lease", place: "Austin" } });
    expect(r.isError).toBe(true);
  });

  it("get_home returns the detail view", async () => {
    const r = await client.callTool({ name: "get_home", arguments: { id: "sfp-buy-001" } });
    const out = detailOutputSchema.parse(r.structuredContent);
    expect(out.view).toBe("detail");
    expect(out.monthly.parts.principal_interest).toBeGreaterThan(0);
    expect(out.checks.find((c) => c.label === "Flood zone")?.source).toMatch(/not a FEMA check/);
  });

  it("get_home reports an unknown id", async () => {
    const r = await client.callTool({ name: "get_home", arguments: { id: "nope" } });
    expect(r.isError).toBe(true);
  });

  it("compare_homes returns rows and what each home gives up", async () => {
    const r = await client.callTool({ name: "compare_homes", arguments: { ids: ["sfp-buy-001", "sfp-buy-002", "sfp-buy-003"], commute_to: "Stanford" } });
    const out = compareOutputSchema.parse(r.structuredContent);
    expect(out.homes).toHaveLength(3);
    expect(out.rows.map((x) => x.label)).toContain("Drive to Stanford University (est.)");
    for (const h of out.homes) expect(h.give_up.length).toBeGreaterThan(0);
  });

  it("compare_homes takes the search criteria and returns chips, monthly cost, commute and a verdict per home", async () => {
    const tool = (await client.listTools()).tools.find((t) => t.name === "compare_homes")!;
    expect(Object.keys(tool.inputSchema.properties ?? {})).toEqual(["ids", "commute_to", "criteria"]);
    const props = (tool.outputSchema as unknown as { properties: { homes: { items: { properties: Record<string, unknown> } } } }).properties.homes.items.properties;
    for (const field of ["monthly", "commute", "matched", "misses", "verdict", "features"]) expect(props, field).toHaveProperty(field);

    const search = await client.callTool({ name: "search_homes", arguments: { mode: "rent", place: "Austin, TX", max_price: 2600, beds_min: 2, commute: [{ to: "Downtown Austin", max_minutes: 25 }] } });
    const found = searchOutputSchema.parse(search.structuredContent);
    const ids = found.homes.slice(0, 3).map((h) => h.id);
    const r = await client.callTool({ name: "compare_homes", arguments: { ids, criteria: found.echo } });
    const out = compareOutputSchema.parse(r.structuredContent);
    expect(out.with_criteria).toBe(true);
    expect(new Set(out.homes.map((h) => h.verdict.label)).size).toBe(3);
    out.homes.forEach((h, i) => {
      expect(h.matched).toEqual(found.homes[i]!.matched);
      expect(h.monthly.total).toBe(found.homes[i]!.price);
      expect(h.commute).toEqual([{ to: "Downtown Austin", minutes: found.homes[i]!.commute_min![0] }]);
    });
    // Hosts without the widget get the verdicts and costs as text.
    const text = (r.content as { text: string }[])[0]!.text;
    expect(text).toMatch(/^Comparing 3 homes \(DEMO DATA: synthetic listings, not real homes\), checked against the search criteria\./);
    for (const h of out.homes) expect(text).toContain(`[${h.id}] ${h.address}, ${h.neighborhood}: ${h.verdict.label}. Monthly $${h.monthly.total.toLocaleString("en-US")} rent.`);
  });

  it("estimate_monthly_cost itemizes and labels its assumptions", async () => {
    const r = await client.callTool({ name: "estimate_monthly_cost", arguments: { price: 500_000, down_pct: 20, rate_pct: 6, state: "TX", hoa_monthly: 100 } });
    expect(r.structuredContent).toMatchObject({ total: 3481.54, loan_amount: 400_000 });
    expect((r.content as { text: string }[])[0]!.text).toMatch(/Estimated \$3,481\.54\/mo/);
  });
});

describe("http", () => {
  it("answers GET /mcp with 405 (stateless, no SSE stream)", async () => {
    const res = await fetch(server.url);
    expect(res.status).toBe(405);
  });

  it("serves /health with the loaded snapshot and the package version", async () => {
    const res = await fetch(server.url.replace("/mcp", "/health"));

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/json");
    expect(await res.json()).toEqual({
      ok: true,
      data: { kind: defaultSource.kind, asOf: defaultSource.asOf, listings: defaultSource.all().length },
      version: pkg.version,
    });
  });

  it("answers /health the same way on Vercel, which vercel.json routes to api/health", async () => {
    const vercel = JSON.parse(readFileSync(new URL("../../vercel.json", import.meta.url), "utf8")) as { rewrites: { source: string; destination: string }[] };
    expect(vercel.rewrites).toContainEqual({ source: "/health", destination: "/api/health" });

    const http = createHttpServer(healthHandler);
    await new Promise<void>((resolve) => http.listen(0, "127.0.0.1", resolve));
    try {
      const res = await fetch(`http://127.0.0.1:${(http.address() as AddressInfo).port}/health`);
      expect(res.status).toBe(200);
      expect(await res.json()).toMatchObject({ ok: true, data: { listings: defaultSource.all().length } });
    } finally {
      await new Promise<void>((resolve) => http.close(() => resolve()));
    }
  });
});

describe("telemetry", () => {
  it("writes one JSON line per tool call, and no text from the input", async () => {
    const needle = "Qzzyx7Needle";
    const before = stdout.length;

    await client.callTool({ name: "search_homes", arguments: { ...DEMO_QUERY, place: `Zilker ${needle}` } });

    const written = stdout.slice(before);
    expect(written).toHaveLength(1);
    expect(JSON.parse(written[0]!)).toMatchObject({ event: "tool_call", tool: "search_homes", ok: true, mode: "rent", metro: "austin" });
    expect(written[0]).not.toContain(needle);
    expect(written[0]).not.toContain("natural light");
  });
});
