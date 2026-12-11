/**
 * The log line one tool call emits, driven through the real MCP server and the
 * SDK's client over an in-memory transport, so the wiring in mcp.ts is part of
 * what is tested.
 */
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { describe, expect, it } from "vitest";
import type { SearchOutput } from "../../src/core/schemas.js";
import { createServer } from "../../src/server/mcp.js";
import { logged, UNEXPECTED_ERROR, type ToolLog } from "../../src/server/telemetry.js";
import type { Listing } from "../../src/types.js";
import { listing, sourceOf } from "../helpers/fixtures.js";

/**
 * Five Zilker rentals. Three match a 2-bed, laundry, $2,600 search, which is
 * enough that the search offers no fallbacks; two do not match.
 */
const LISTINGS: Listing[] = [
  listing("a", { price: 2400, beds: 2, has: ["in_unit_laundry", "dog_ok", "fenced_yard"] }),
  listing("b", { price: 2500, beds: 3, has: ["in_unit_laundry", "dog_ok"] }),
  listing("e", { price: 2550, beds: 2, has: ["in_unit_laundry", "dog_ok"] }),
  listing("c", { price: 3400, beds: 2, has: ["in_unit_laundry", "dog_ok"] }),
  listing("d", { price: 2200, beds: 1, lacks: ["in_unit_laundry"] }),
];

/** Calls tools against a server whose sink collects lines instead of writing stdout. */
async function callTools(args: { name: string; arguments: Record<string, unknown> }[], listings = LISTINGS) {
  const lines: ToolLog[] = [];
  const outputs: unknown[] = [];
  const server = createServer(sourceOf(listings), (line) => lines.push(line));
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "telemetry-test", version: "1.0.0" });
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
  try {
    for (const call of args) outputs.push((await client.callTool(call)).structuredContent);
  } finally {
    await client.close();
    await server.close();
  }
  return { lines, outputs };
}

const tally = (line: ToolLog) => Object.values(line.receipts as Record<string, number>).reduce((a, b) => a + b, 0);

const SEARCH = {
  mode: "rent",
  place: "Zilker",
  max_price: 2600,
  beds_min: 2,
  must_have: ["in_unit_laundry"],
  nice_to_have: ["fenced_yard"],
  pets: ["dog"],
  other_requests: ["quiet street"],
};

describe("search_homes telemetry", () => {
  it("emits exactly one line with the counts, the filter categories and the receipt tally", async () => {
    const { lines, outputs } = await callTools([{ name: "search_homes", arguments: SEARCH }]);

    expect(lines).toHaveLength(1);
    const line = lines[0]!;
    expect(line).toMatchObject({
      event: "tool_call",
      tool: "search_homes",
      ok: true,
      mode: "rent",
      metro: "austin",
      shown: 3,
      total_matches: 3,
      zero_result: false,
      filters: ["max_price", "beds_min", "must_have", "nice_to_have", "pets", "other_requests"],
      must_have: ["in_unit_laundry"],
      nice_to_have: ["fenced_yard"],
    });
    expect(line.duration_ms).toBeTypeOf("number");
    expect(line.error_kind).toBeUndefined();
    // Three match, which is enough that no fallbacks are computed.
    expect(line).toMatchObject({ near_misses: 0, single_changes: false, relaxation: false, nearby: false });
    // Keyed by the receipt's own status names, and every receipt line counted once.
    const { criteria } = outputs[0] as SearchOutput;
    expect(Object.keys(line.receipts as object)).toEqual(["applied", "approximated", "unverified", "declined", "unsupported"]);
    expect(tally(line)).toBe(criteria.length);
    // The one ask that fits no field.
    expect((line.receipts as Record<string, number>).unsupported).toBe(1);
  });

  it("reports the fallbacks it offered when too few matched", async () => {
    const { lines } = await callTools([{ name: "search_homes", arguments: { ...SEARCH, max_price: 2300 } }]);

    expect(lines[0]).toMatchObject({ ok: true, shown: 0, total_matches: 0, zero_result: true, relaxation: true, single_changes: true });
    expect(lines[0]!.near_misses).toBeGreaterThan(0);
  });

  it("names the year-built and days-on-market filters as their own categories, in schema order", async () => {
    const { lines } = await callTools([
      { name: "search_homes", arguments: { mode: "rent", place: "Zilker", beds_min: 2, year_built_min: 2000, days_on_market_min: 60 } },
    ]);

    expect(lines[0]!.filters).toEqual(["beds_min", "year_built_min", "days_on_market_min"]);
  });

  it("counts a declined criterion, the fair-housing signal", async () => {
    const { lines } = await callTools([{ name: "search_homes", arguments: { mode: "rent", place: "Zilker", other_requests: ["a good Christian neighborhood"] } }]);

    expect((lines[0]!.receipts as Record<string, number>).declined).toBe(1);
  });

  it("logs ok:false with an error kind when the place is outside the data, and no result counts", async () => {
    const { lines } = await callTools([{ name: "search_homes", arguments: { mode: "buy", place: "Brooklyn" } }]);

    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ tool: "search_homes", ok: false, error_kind: "place_not_covered", mode: "buy", metro: "unresolved" });
    expect(lines[0]!.total_matches).toBeUndefined();
    expect(lines[0]!.receipts).toBeUndefined();
  });
});

describe("what a log line never carries", () => {
  const NEEDLE = "Qzzyx7Needle";

  it("keeps a distinctive string out of the line, from a place that resolves and from other_requests", async () => {
    const { lines } = await callTools([{ name: "search_homes", arguments: { mode: "rent", place: `Zilker ${NEEDLE}`, other_requests: [`${NEEDLE} please`] } }]);

    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ ok: true, metro: "austin" });
    expect(JSON.stringify(lines[0])).not.toContain(NEEDLE);
  });

  it("keeps it out of the line when the place does not resolve either", async () => {
    const { lines } = await callTools([{ name: "search_homes", arguments: { mode: "rent", place: NEEDLE, other_requests: [NEEDLE] } }]);

    expect(lines[0]).toMatchObject({ ok: false, metro: "unresolved" });
    expect(JSON.stringify(lines[0])).not.toContain(NEEDLE);
  });

  it("drops a tag the input schema would not allow, so the field stays a closed set", async () => {
    const { lines } = await callTools([{ name: "search_homes", arguments: { mode: "rent", place: "Zilker", nice_to_have: ["fenced_yard"], [NEEDLE]: "x" } }]);

    expect(lines[0]!.nice_to_have).toEqual(["fenced_yard"]);
    expect(JSON.stringify(lines[0])).not.toContain(NEEDLE);
  });
});

describe("the id tools and the cost tool", () => {
  it("logs the id count and whether it was found", async () => {
    const { lines } = await callTools([
      { name: "get_home", arguments: { id: "a" } },
      { name: "get_home", arguments: { id: "no-such-home" } },
    ]);

    expect(lines[0]).toMatchObject({ tool: "get_home", ok: true, id_count: 1, found: 1, not_found: 0 });
    expect(lines[1]).toMatchObject({ tool: "get_home", ok: false, error_kind: "not_found", id_count: 1, found: 0, not_found: 1 });
  });

  it("logs how many compared ids resolved, and whether criteria came with them", async () => {
    const { lines } = await callTools([
      { name: "compare_homes", arguments: { ids: ["a", "b"], criteria: { mode: "rent", place: "Zilker" } } },
      { name: "compare_homes", arguments: { ids: ["a", "no-such-home"] } },
    ]);

    expect(lines[0]).toMatchObject({ tool: "compare_homes", ok: true, id_count: 2, found: 2, not_found: 0, with_criteria: true });
    expect(lines[1]).toMatchObject({ tool: "compare_homes", ok: false, error_kind: "bad_ids", id_count: 2, found: 1, not_found: 1, with_criteria: false });
  });

  it("logs the state for a cost estimate and nothing about the price", async () => {
    const { lines } = await callTools([{ name: "estimate_monthly_cost", arguments: { price: 812345, state: "TX" } }]);

    expect(lines[0]).toMatchObject({ tool: "estimate_monthly_cost", ok: true, state: "TX" });
    expect(JSON.stringify(lines[0])).not.toContain("812345");
  });
});

describe("an exception", () => {
  /** A handler that throws, with the internal detail an error message usually carries. */
  function boomCall() {
    const lines: ToolLog[] = [];
    const errors: unknown[][] = [];
    const realError = console.error;
    console.error = (...args: unknown[]) => void errors.push(args);
    const boom = logged(
      (line) => lines.push(line),
      "search_homes",
      () => {
        throw new Error("ENOENT /var/task/secret detail");
      },
    );
    return boom({})
      .then((result) => ({ result, lines, errors }))
      .finally(() => void (console.error = realError));
  }

  it("logs ok:false unhandled, with no detail from the error in the line", async () => {
    const { lines } = await boomCall();

    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ event: "tool_call", tool: "search_homes", ok: false, error_kind: "unhandled" });
    expect(JSON.stringify(lines[0])).not.toContain("secret detail");
  });

  it("answers the model with one plain line and never the error's own message", async () => {
    const { result } = await boomCall();

    expect(result.isError).toBe(true);
    const text = (result.content as { text: string }[])[0]!.text;
    expect(text).toBe(UNEXPECTED_ERROR);
    expect(text).toMatch(/unexpected error/i);
    expect(text).toMatch(/again/i);
    expect(JSON.stringify(result)).not.toMatch(/ENOENT|secret detail|var\/task/);
  });

  it("keeps the error itself on stderr, where the deployment's logs can show it", async () => {
    const { errors } = await boomCall();

    expect(errors).toHaveLength(1);
    expect(String(errors[0])).toMatch(/search_homes threw/);
    expect(String(errors[0]![1])).toMatch(/secret detail/);
  });
});
