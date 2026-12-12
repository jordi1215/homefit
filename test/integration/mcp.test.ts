/**
 * Protocol end to end: the real HTTP server on a random port, the real MCP
 * client from the SDK, Streamable HTTP in between.
 */
import { readFileSync } from "node:fs";
import { createServer as createHttpServer } from "node:http";
import type { AddressInfo } from "node:net";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { compareOutputSchema, detailOutputSchema, searchOutputSchema } from "../../src/core/schemas.js";
import { defaultSource, type ListingSource } from "../../src/data/source.js";
import { createServer, WIDGET_URI } from "../../src/server/mcp.js";
import { ICON_URL, SERVER_VERSION, serverVersion } from "../../src/server/build-info.js";
import { ICON_PNG } from "../../src/server/icon.js";
import { WIDGET_HTML } from "../../src/widget/html.js";
import { widgetCsp } from "../../harness/server.js";
import { UNEXPECTED_ERROR, type ToolLog } from "../../src/server/telemetry.js";
import { startServer } from "../../src/server/dev.js";
import { MAX_BODY_BYTES } from "../../src/server/http.js";
import healthHandler from "../../api/health.js";
import iconHandler from "../../api/icon.js";
import mcpHandler from "../../api/mcp.js";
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
    expect(info).toMatchObject({ name: "homefit", title: "HomeFit", version: SERVER_VERSION });
    expect(info.icons).toEqual([{ src: ICON_URL, mimeType: "image/png", sizes: ["128x128"] }]);
    // The icon's URL carries a hash of its bytes, so a changed icon is a new URL.
    const { createHash } = await import("node:crypto");
    expect(ICON_URL).toBe(`https://homefit-theta.vercel.app/icon.png?v=${createHash("sha256").update(ICON_PNG).digest("hex").slice(0, 12)}`);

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
      // Loadable from another origin, including a page that isolates itself.
      expect(res.headers.get("cross-origin-resource-policy")).toBe("cross-origin");
      expect(res.headers.get("access-control-allow-origin")).toBe("*");
      const png = Buffer.from(await res.arrayBuffer());
      expect(res.headers.get("content-length")).toBe(String(png.length));
      expect(png.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
      // IHDR width and height.
      expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([128, 128]);
      expect(png.length).toBeLessThan(8 * 1024);

      const head = await fetch(`http://127.0.0.1:${(http.address() as AddressInfo).port}${path}`, { method: "HEAD" });
      expect(head.status).toBe(200);
      expect(head.headers.get("content-type")).toBe("image/png");
    } finally {
      await new Promise<void>((resolve) => http.close(() => resolve()));
    }
  });
});

describe("serverVersion", () => {
  it("carries the deployed commit on Vercel, so each deploy reports a new version, and the package version elsewhere", () => {
    expect(serverVersion({ VERCEL_GIT_COMMIT_SHA: "88079dd92988d089ef5441b1b70342c0e61fdaab" })).toBe(`${pkg.version}+88079dd`);
    expect(serverVersion({})).toBe(pkg.version);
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
      search_homes: WIDGET_URI,
      get_home: WIDGET_URI,
      compare_homes: WIDGET_URI,
      estimate_monthly_cost: undefined,
    });
    // No legacy Apps SDK template key.
    for (const t of tools) expect(t._meta?.["openai/outputTemplate"], t.name).toBeUndefined();
  });
});

describe("resources", () => {
  it("serves the widget as an MCP Apps resource that loads nothing external", async () => {
    const { resources } = await client.listResources();
    expect(resources.map((r) => [r.uri, r.mimeType])).toEqual([[WIDGET_URI, "text/html;profile=mcp-app"]]);
    const { contents } = await client.readResource({ uri: WIDGET_URI });
    expect(contents).toHaveLength(1);
    const c = contents[0]! as { mimeType: string; text: string; _meta?: Record<string, unknown> & { ui?: Record<string, unknown> } };
    expect(c.mimeType).toBe("text/html;profile=mcp-app");
    expect(c.text).toMatch(/^<!doctype html>/i);
    expect(c.text).toContain("ui/initialize");
    // The bundle carries URL strings from library code (schema ids), but the
    // page itself loads nothing from another origin.
    expect(c.text).not.toMatch(/\b(src|href)\s*=\s*["']?(https?:)?\/\//i);
    expect(c.text).not.toMatch(/url\(\s*["']?(https?:)?\/\//i);
    expect(c.text).not.toMatch(/@import/i);
    expect(c._meta?.ui).toEqual({
      csp: { connectDomains: [], resourceDomains: ["https://tile.openstreetmap.org"] },
      prefersBorder: true,
      preferredDisplayMode: "inline",
    });
    // ChatGPT's own keys carry the same tile host.
    expect(c._meta?.["openai/widgetCSP"]).toEqual({ connect_domains: [], resource_domains: ["https://tile.openstreetmap.org"] });
    expect(c._meta?.["openai/widgetPrefersBorder"]).toBe(true);
  });

  it("names the widget by a hash of its HTML, so a changed widget gets a new URI that hosts fetch fresh", async () => {
    const { createHash } = await import("node:crypto");
    const hash = createHash("sha256").update(WIDGET_HTML).digest("hex").slice(0, 12);
    expect(WIDGET_URI).toBe(`ui://homefit/app-${hash}.html`);
    const { contents } = await client.readResource({ uri: WIDGET_URI });
    expect((contents[0] as { text: string }).text).toBe(WIDGET_HTML);
  });

  it("declares a CSP that lets the widget load street tiles and nothing else from outside", async () => {
    const { contents } = await client.readResource({ uri: WIDGET_URI });
    const csp = widgetCsp((contents[0] as { _meta?: Record<string, unknown> })._meta);
    expect(csp).toContain("img-src data: blob: https://tile.openstreetmap.org");
    expect(csp).toContain("connect-src 'none'");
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
    const text = (r.content as { text: string }[])[0]!.text;
    // What went wrong, where it does work, and what to try instead.
    expect(text).toMatch(/outside the areas this app covers/);
    expect(text).toMatch(/Austin, TX; SF Peninsula, CA; South Bay, CA/);
    expect(text).toMatch(/Try a city, neighborhood or ZIP/);
    expect(r.structuredContent).toBeUndefined();
  });

  it("answers no matches with a result, not an error: zero homes is a true answer", async () => {
    const r = await client.callTool({ name: "search_homes", arguments: { mode: "rent", place: "Austin, TX", max_price: 300 } });
    expect(r.isError).toBeFalsy();
    const out = searchOutputSchema.parse(r.structuredContent);
    expect(out.total_matches).toBe(0);
    expect(out.homes).toEqual([]);
    expect(out.relaxation?.adds).toBeGreaterThan(0);
    expect((r.content as { text: string }[])[0]!.text).toMatch(/^0 matches in Austin, TX/);
  });

  it("rejects input outside the schema", async () => {
    const r = await client.callTool({ name: "search_homes", arguments: { mode: "lease", place: "Austin" } });
    expect(r.isError).toBe(true);
  });

  it("caps the free text an argument may carry, so an error cannot echo an unbounded string", async () => {
    const { tools } = await client.listTools();
    const props = tools.find((t) => t.name === "search_homes")!.inputSchema.properties as Record<string, { maxLength?: number; maxItems?: number }>;
    expect(props.place!.maxLength).toBe(120);
    expect(props.other_requests!.maxItems).toBe(12);

    const r = await client.callTool({ name: "search_homes", arguments: { mode: "rent", place: "x".repeat(5_000) } });
    expect(r.isError).toBe(true);
    const text = (r.content as { text: string }[])[0]!.text;
    expect(text).toMatch(/at most 120 character/);
    expect(text.length).toBeLessThan(300);
  });

  it("compare_homes says when it could not place commute_to, instead of dropping the row in silence", async () => {
    const r = await client.callTool({ name: "compare_homes", arguments: { ids: ["sfp-buy-001", "sfp-buy-002"], commute_to: "Mars" } });
    expect(r.isError).toBeFalsy();
    const out = compareOutputSchema.parse(r.structuredContent);
    expect(out.commute_note).toMatch(/don't know where "Mars" is/);
    expect(out.commute_to).toBeUndefined();
    expect(out.rows.map((x) => x.label).filter((l) => l.startsWith("Drive to"))).toEqual([]);
    for (const h of out.homes) expect(h.commute).toEqual([]);
    expect((r.content as { text: string }[])[0]!.text).toMatch(/don't know where "Mars" is/);
  });

  it("compare_homes refuses one id twice with the same answer as one id", async () => {
    const r = await client.callTool({ name: "compare_homes", arguments: { ids: ["sfp-buy-001", "sfp-buy-001"] } });
    expect(r.isError).toBe(true);
    expect((r.content as { text: string }[])[0]!.text).toMatch(/2 to 4 different home ids/);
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
  const post = (body: string) =>
    fetch(server.url, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" }, body });

  it("answers GET /mcp with 405 (stateless, no SSE stream)", async () => {
    const res = await fetch(server.url);
    expect(res.status).toBe(405);
  });

  it("answers a body that is not JSON with a JSON-RPC parse error, not a 500", async () => {
    const res = await post("this is not json");
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ jsonrpc: "2.0", error: { code: -32700, message: "Parse error. The body of a POST to this endpoint must be JSON-RPC 2.0." }, id: null });
  });

  it("refuses a body over the cap before parsing it", async () => {
    const res = await post(JSON.stringify({ pad: "x".repeat(MAX_BODY_BYTES + 1) }));
    expect(res.status).toBe(413);
    const body = (await res.json()) as { error: { code: number; message: string } };
    expect(body.error.code).toBe(-32600);
    expect(body.error.message).toMatch(/Request too large/);
  });

  it("answers valid JSON that is not a JSON-RPC message with a parse error", async () => {
    const res = await post("[1,2,3]");
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe(-32700);
  });

  it("answers the same way on Vercel, where api/mcp.ts hands the body on", async () => {
    const vercel = JSON.parse(readFileSync(new URL("../../vercel.json", import.meta.url), "utf8")) as { rewrites: { source: string; destination: string }[] };
    expect(vercel.rewrites).toContainEqual({ source: "/mcp", destination: "/api/mcp" });

    const http = createHttpServer(mcpHandler);
    await new Promise<void>((resolve) => http.listen(0, "127.0.0.1", resolve));
    const url = `http://127.0.0.1:${(http.address() as AddressInfo).port}/mcp`;
    const send = (body: string) => fetch(url, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" }, body });
    try {
      const bad = await send("not json at all");
      expect(bad.status).toBe(400);
      expect((await bad.json()).error.code).toBe(-32700);

      // And a real call still works through the same handler.
      const ok = await send(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } } }));
      expect(ok.status).toBe(200);
      expect((await ok.json()).result.serverInfo.name).toBe("homefit");
    } finally {
      await new Promise<void>((resolve) => http.close(() => resolve()));
    }
  });

  it("serves /health with the loaded snapshot and the package version", async () => {
    const res = await fetch(server.url.replace("/mcp", "/health"));

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/json");
    expect(await res.json()).toEqual({
      ok: true,
      data: { kind: defaultSource.kind, asOf: defaultSource.asOf, label: defaultSource.label, listings: defaultSource.all().length },
      version: pkg.version,
      widget: WIDGET_URI,
      icon: ICON_URL,
    });
    // `kind` is "demo" both when demo data is the point and when a snapshot failed to load; the label separates them.
    expect(defaultSource.label).toBe("Demo data, not for sale");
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

/**
 * No handler throws today. If one ever does, the SDK hands the error's own
 * message to the model, so this pins what the model is told instead.
 */
describe("a handler that throws", () => {
  const broken: ListingSource = {
    kind: "demo",
    asOf: "2026-12-09",
    label: "broken",
    all: () => {
      throw new Error("ENOENT: /var/task/data/demo-listings.json");
    },
    byId: () => {
      throw new Error("ENOENT: /var/task/data/demo-listings.json");
    },
  };

  it("answers one plain line, logs the kind, and leaks neither the message nor a stack", async () => {
    const lines: ToolLog[] = [];
    const errors: unknown[][] = [];
    const realError = console.error;
    console.error = (...args: unknown[]) => void errors.push(args);
    const mcp = createServer(broken, (line) => lines.push(line));
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    const c = new Client({ name: "broken-test", version: "1.0.0" });
    await Promise.all([mcp.connect(serverSide), c.connect(clientSide)]);
    try {
      const r = await c.callTool({ name: "search_homes", arguments: { mode: "rent", place: "Austin, TX" } });

      expect(r.isError).toBe(true);
      expect((r.content as { text: string }[])[0]!.text).toBe(UNEXPECTED_ERROR);
      expect(JSON.stringify(r)).not.toMatch(/ENOENT|var\/task|at Object/);
      expect(lines).toHaveLength(1);
      expect(lines[0]).toMatchObject({ tool: "search_homes", ok: false, error_kind: "unhandled" });
      expect(JSON.stringify(lines[0])).not.toMatch(/ENOENT/);
      // The detail is on stderr, which is where the deployment's logs read it.
      expect(String(errors[0]?.[1])).toMatch(/ENOENT/);
    } finally {
      console.error = realError;
      await c.close();
      await mcp.close();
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
