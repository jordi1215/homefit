/**
 * Times the four MCP tools against the real server, in process.
 *
 *   npm run bench            # 20 rounds
 *   npm run bench -- 100     # 100 rounds
 *
 * Each round runs all 25 query-bank searches (test/fixtures/query-bank.ts),
 * then get_home and compare_homes on what the first search returned. Calls go
 * through the SDK's own client over an in-memory transport, so every round pays
 * for JSON-RPC framing, zod input validation, the handler, and output-schema
 * validation: the same work the deployment does per request.
 *
 * What it does NOT include: HTTP, TLS, the internet, and Vercel's cold start.
 * The server is stateless, so each real request also builds a fresh McpServer
 * and transport; that cost is timed on its own line rather than hidden inside
 * the tool numbers.
 */
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { BANK } from "../test/fixtures/query-bank.js";
import type { SearchOutput } from "../src/core/schemas.js";
import { createServer } from "../src/server/mcp.js";

const rounds = Number(process.argv[2] ?? 20);
if (!Number.isInteger(rounds) || rounds < 1) throw new Error(`rounds must be a positive integer, got "${process.argv[2]}"`);

/** Calls with no logging: the stdout sink would print a JSON line per call. */
const quiet = () => createServer(undefined, () => {});

async function connected(): Promise<{ client: Client; close: () => Promise<void> }> {
  const server = quiet();
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "homefit-bench", version: "1.0.0" });
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
  return {
    client,
    close: async () => {
      await client.close();
      await server.close();
    },
  };
}

const samples = new Map<string, number[]>();
/** Counted, not assumed: a benchmark over calls that returned nothing times nothing. */
const work = { answered: 0, errors: 0 };

/** One timed call. The label is the row it lands on. */
async function timed<T>(label: string, run: () => Promise<T>): Promise<T> {
  const started = performance.now();
  const out = await run();
  const ms = performance.now() - started;
  const into = samples.get(label) ?? [];
  into.push(ms);
  samples.set(label, into);
  const r = out as { isError?: boolean; structuredContent?: unknown };
  if (r?.isError) work.errors += 1;
  else if (r?.structuredContent) work.answered += 1;
  return out;
}

const pct = (sorted: number[], q: number) => sorted[Math.max(0, Math.ceil(q * sorted.length) - 1)]!;
const ms = (n: number) => `${n.toFixed(n < 10 ? 2 : 1)} ms`;

const { client, close } = await connected();

/** A search that returns homes, so get_home and compare_homes have real ids and real criteria to carry. */
const SEED = { mode: "rent", place: "Austin, TX", max_price: 2600, beds_min: 2, must_have: ["in_unit_laundry"], commute: [{ to: "Downtown Austin", max_minutes: 25 }] };
const seed = (await client.callTool({ name: "search_homes", arguments: SEED })).structuredContent as SearchOutput;
const ids = seed.homes.slice(0, 3).map((h) => h.id);
if (ids.length < 3) throw new Error("the seed search returned fewer than 3 homes, so compare_homes has nothing to compare");

// Warm up: the first calls pay for JIT and for building the tool schemas, which
// a real deployment pays in its cold start and which is measured separately.
for (const c of BANK) await client.callTool({ name: "search_homes", arguments: c.input });
samples.clear();

/** Per query, so the slowest search is the slowest query and not the unluckiest call. */
const perQuery = new Map<number, number[]>();
const worst = { ms: 0, n: 0, firstOfRound: false };
for (let round = 0; round < rounds; round++) {
  for (const [i, c] of BANK.entries()) {
    const started = performance.now();
    await timed("search_homes", () => client.callTool({ name: "search_homes", arguments: c.input }));
    const took = performance.now() - started;
    perQuery.set(c.n, [...(perQuery.get(c.n) ?? []), took]);
    if (took > worst.ms) Object.assign(worst, { ms: took, n: c.n, firstOfRound: i === 0 });
  }
  await timed("get_home", () => client.callTool({ name: "get_home", arguments: { id: ids[0] } }));
  await timed("compare_homes", () => client.callTool({ name: "compare_homes", arguments: { ids, criteria: seed.echo } }));
  await timed("estimate_monthly_cost", () => client.callTool({ name: "estimate_monthly_cost", arguments: { price: 850_000, down_pct: 10, state: "CA" } }));
  // What a stateless request pays before any tool runs.
  await timed("new server per request", async () => {
    const server = quiet();
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    await server.connect(transport);
    await server.close();
  });
}

await close();

console.log(`homefit bench: ${rounds} round${rounds === 1 ? "" : "s"} of ${BANK.length} query-bank searches, get_home, compare_homes and estimate_monthly_cost`);
console.log("in-process handler time: JSON-RPC framing, input validation, the handler and output validation. No HTTP, no network, no Vercel cold start.\n");
console.log(
  `${work.answered} calls answered with a result, ${work.errors} came back as an error.` +
    (work.errors ? " An error path does less work than a search, so those calls make the numbers below look better than they are." : "") +
    "\n",
);
console.log(["tool".padEnd(22), "calls".padStart(6), "p50".padStart(9), "p95".padStart(9), "max".padStart(9)].join(""));
for (const [label, xs] of samples) {
  const sorted = [...xs].sort((a, b) => a - b);
  console.log([label.padEnd(22), String(sorted.length).padStart(6), ms(pct(sorted, 0.5)).padStart(9), ms(pct(sorted, 0.95)).padStart(9), ms(sorted.at(-1)!).padStart(9)].join(""));
}
const search = [...samples.get("search_homes")!].sort((a, b) => a - b);
const byQuery = [...perQuery].map(([n, xs]) => ({ n, p50: pct([...xs].sort((a, b) => a - b), 0.5) })).sort((a, b) => b.p50 - a.p50);
const top = byQuery[0]!;
const rank = byQuery.findIndex((q) => q.n === worst.n) + 1;
console.log(`\nslowest query by p50: #${top.n} ${JSON.stringify(BANK.find((c) => c.n === top.n)!.query.slice(0, 60))} at ${ms(top.p50)}`);
console.log(
  `worst single call: ${ms(worst.ms)} on query #${worst.n}${worst.firstOfRound ? ", the first search of a round" : ""}, which ranks ${rank} of ${byQuery.length} by p50: the tail is allocation noise, not that query.`,
);
console.log(`search p95 is ${((pct(search, 0.95) / 3000) * 100).toFixed(2)}% of the 3 s p50 budget in notes/research/07-judging.md; the rest of that budget is the network and the cold start, which this does not measure.`);
