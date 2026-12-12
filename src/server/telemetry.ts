import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { resolvePlace } from "../core/place.js";
import { criterionSchema, searchInputShape, type Criterion, type SearchInput, type SearchOutput } from "../core/schemas.js";
import { TAGS, type Listing, type Tag } from "../types.js";

/**
 * One JSON line per tool call, written to stdout, which Vercel captures. It is
 * the same shape of signal HiringCafe's own ChatGPT app reports: tool success,
 * result counts and the filter categories used.
 *
 * Deliberately never logged: the `place` string as the user typed it, the
 * `other_requests` text, addresses, listing ids, request headers, IP, and any
 * user or session identifier. A log line carries only counts, booleans and
 * fixed enums, so no sentence a user wrote can reach it. `place` is reduced to
 * the covered metro it resolved to; free-text asks are reduced to receipt
 * counts by status; tags are filtered against TAGS on the way out, so the field
 * stays a closed set even if input validation changes. Nothing else of the
 * conversation reaches this server, so there is nothing else to drop.
 */
export type ToolName = "search_homes" | "get_home" | "compare_homes" | "estimate_monthly_cost";

/**
 * Why a call failed. The handlers return these; input that fails its zod schema
 * is rejected by the MCP SDK before a handler runs, so it never appears here.
 */
export type ErrorKind = "place_not_covered" | "not_found" | "bad_ids" | "unhandled";

/** Counts, booleans and closed sets. No free text can be a log value. */
export type LogValue = string | number | boolean | readonly string[] | Record<string, number>;

/** What one tool contributes to its line, beyond the fields every line has. */
export type Fields = Record<string, LogValue>;

export type ToolLog = {
  event: "tool_call";
  tool: ToolName;
  ok: boolean;
  error_kind?: ErrorKind;
  duration_ms: number;
} & Record<string, LogValue | undefined>;

export type LogSink = (line: ToolLog) => void;

export const stdoutSink: LogSink = (line) => console.log(JSON.stringify(line));

/** The MCP result of one call, plus what may be logged about it. */
export type Outcome =
  | { ok: true; fields: Fields; result: CallToolResult }
  | { ok: false; kind: ErrorKind; fields?: Fields; result: CallToolResult };

/** A failure the model should read out: one line of plain text, flagged as an error. */
export function errorResult(message: string): CallToolResult {
  return { isError: true, content: [{ type: "text", text: message }] };
}

/**
 * What the model is told when a handler throws. An exception means a bug here,
 * so its message is for the logs, not for the user: the SDK would otherwise
 * hand `err.message` straight to the model, which leaks internals and tells the
 * user nothing they can act on.
 */
export const UNEXPECTED_ERROR = "homefit hit an unexpected error, so this request did not finish. Try the same request again; if it keeps failing, homefit needs a fix on our side.";

/**
 * The one place a tool call is timed and logged. Each tool passes a handler that
 * returns its MCP result and its own fields; everything else is shared. An
 * exception is logged as `unhandled`, with its message and stack on stderr for
 * the deployment's logs, and answered with `UNEXPECTED_ERROR`.
 */
export function logged<A>(log: LogSink, tool: ToolName, run: (args: A) => Outcome): (args: A) => Promise<CallToolResult> {
  return async (args: A) => {
    const started = performance.now();
    const since = () => Math.round((performance.now() - started) * 10) / 10;
    try {
      const outcome = run(args);
      const head = outcome.ok ? { ok: true as const } : { ok: false as const, error_kind: outcome.kind };
      log({ event: "tool_call", tool, ...head, duration_ms: since(), ...outcome.fields });
      return outcome.result;
    } catch (err) {
      log({ event: "tool_call", tool, ok: false, error_kind: "unhandled", duration_ms: since() });
      console.error(`${tool} threw`, err);
      return errorResult(UNEXPECTED_ERROR);
    }
  };
}

/**
 * Filter categories, in schema order so every line lists them the same way.
 * `mode` and `place` are left out: each has its own field.
 */
const FILTER_FIELDS = Object.keys(searchInputShape).filter((k) => k !== "mode" && k !== "place") as (keyof SearchInput)[];

const RECEIPT_STATUSES = criterionSchema.shape.status.options;

/** Present, and not an empty list. An empty `must_have: []` filters nothing. */
function isSet(v: unknown): boolean {
  return v !== undefined && v !== null && !(Array.isArray(v) && v.length === 0);
}

function knownTags(v: unknown): Tag[] {
  return Array.isArray(v) ? v.filter((t): t is Tag => (TAGS as readonly string[]).includes(t as string)) : [];
}

/**
 * What the arguments asked for. Available whether or not the search succeeded.
 * `resolvePlace` is pure and reads the in-memory gazetteer, so resolving again
 * here costs one more scan and cannot disagree with the search's own answer.
 */
export function searchArgFields(args: SearchInput, listings: readonly Listing[] = []): Fields {
  const place = resolvePlace(args.place, listings);
  return {
    mode: args.mode,
    metro: place.ok ? place.metro : "unresolved",
    filters: FILTER_FIELDS.filter((f) => isSet(args[f])),
    must_have: knownTags(args.must_have),
    nice_to_have: knownTags(args.nice_to_have),
  };
}

/** What the search found, and which fallbacks it offered. */
export function searchResultFields(o: SearchOutput): Fields {
  return {
    shown: o.homes.length,
    total_matches: o.total_matches,
    zero_result: o.total_matches === 0,
    near_misses: o.near_misses.length,
    single_changes: Boolean(o.single_changes),
    relaxation: Boolean(o.relaxation),
    nearby: Boolean(o.nearby),
    receipts: receiptCounts(o.criteria),
  };
}

function receiptCounts(criteria: Criterion[]): Record<Criterion["status"], number> {
  const counts = Object.fromEntries(RECEIPT_STATUSES.map((s) => [s, 0])) as Record<Criterion["status"], number>;
  for (const c of criteria) counts[c.status] += 1;
  return counts;
}

/** The id-lookup tools report how many ids they were given and how many resolved. */
export function idFields(ids: readonly string[], found: number): Fields {
  const unique = new Set(ids).size;
  return { id_count: unique, found, not_found: unique - found };
}
