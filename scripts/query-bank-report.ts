/**
 * Writes docs/QUERY-BANK.md: every case in test/fixtures/query-bank.ts run
 * through the real searchHomes on the committed demo data, with a plain-English
 * reading of each receipt.
 *
 * The output is deterministic (no dates, no timestamps), so
 * test/unit/query-bank-report.test.ts can assert the committed file matches.
 *
 *   npm run docs:query-bank
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Criterion, SearchOutput } from "../src/core/schemas.js";
import { TAGS, type Tag } from "../src/types.js";
import { BANK, type Case, type Status, run } from "../test/fixtures/query-bank.js";

/** The four plain-English buckets the receipt's five statuses collapse into. */
type Handling = "applied" | "approximated" | "not_checked" | "declined";

const HANDLING: Record<Status, Handling> = {
  applied: "applied",
  approximated: "approximated",
  unverified: "not_checked",
  unsupported: "not_checked",
  declined: "declined",
};

/** Group order in a cell: what ran, what was estimated, what was skipped, what was refused. */
const GROUPS: { handling: Handling; label: string; suffix?: string }[] = [
  { handling: "applied", label: "Applied" },
  { handling: "approximated", label: "Approximated" },
  { handling: "not_checked", label: "Not checked" },
  { handling: "declined", label: "Declined", suffix: " (fair housing)" },
];

/**
 * Short, unambiguous nouns for the doc. TAG_SHORT reads "HOA: not stated" on a
 * card, which in a list of applied criteria would not say which way the filter
 * ran, so the doc names each tag in full. Typed over Tag, so a new tag fails
 * the typecheck until it gets a name here.
 */
const TAG_NAME: Record<Tag, string> = {
  fenced_yard: "fenced yard",
  adu: "ADU",
  in_unit_laundry: "in-unit laundry",
  garage: "garage",
  single_story: "single story",
  pool: "pool",
  home_office: "home office",
  no_hoa: "no HOA",
  new_roof: "new roof",
  dog_ok: "dogs allowed",
  cat_ok: "cats allowed",
};

const FIELD_NAME: Record<string, string> = {
  mode: "rent or buy",
  place: "place",
  max_price: "price",
  max_monthly_cost: "monthly cost",
  beds_min: "beds",
  baths_min: "baths",
  sqft_min: "square feet",
  year_built_min: "year built",
  days_on_market_min: "days on market",
  property_types: "property type",
  avoid_flood_zone: "flood zone",
  must_have_strict: "confirmed only",
  exclude_ids: "homes already shown",
};

/** Criterion fields the cell leaves out: every search states them and every row would repeat them. */
function isObvious(c: Criterion): boolean {
  return c.field === "mode" || (c.field === "place" && c.status === "applied");
}

/**
 * The receipt field as a short noun. A free-text ask comes back in quotes,
 * both because they are the user's own words and not a homefit filter, and
 * because several contain a comma and would otherwise read as two asks.
 * Throws rather than print a raw field name.
 */
export function criterionName(field: string): string {
  const fixed = FIELD_NAME[field];
  if (fixed !== undefined) return fixed;
  const [prefix, ...rest] = field.split(":");
  const value = rest.join(":");
  if (prefix === "must_have" || prefix === "nice_to_have") {
    const tag = TAGS.find((t) => t === value);
    if (tag) return TAG_NAME[tag];
  }
  if (prefix === "pets") {
    if (value === "dog") return TAG_NAME.dog_ok;
    if (value === "cat") return TAG_NAME.cat_ok;
  }
  if (prefix === "commute") return `drive time to ${value}`;
  if (prefix === "other_requests" || prefix === "unknown") return `"${value}"`;
  throw new Error(`query-bank-report: no plain-English name for receipt field "${field}"`);
}

function list(parts: string[]): string {
  if (parts.length <= 1) return parts.join("");
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

/** What was offered when nothing matched, as one sentence. */
function zeroMatchOffer(o: SearchOutput): string {
  const drops = o.relaxation ? [o.relaxation.field, o.relaxation.also?.field].filter((f): f is string => f !== undefined) : [];
  const offers: string[] = [];
  if (drops.length) offers.push(`offered dropping ${list(drops.map(criterionName))}`);
  if (o.near_misses.length) offers.push(`showed ${o.near_misses.length} near ${o.near_misses.length === 1 ? "miss" : "misses"}`);
  return offers.length ? `Nothing matched; ${offers.join(", and ")}.` : "Nothing matched; no single change or pair of changes adds a home, and nothing came close.";
}

/** The "how it was handled" cell, read off the receipt. */
export function handledCell(o: SearchOutput): string {
  const shown = o.criteria.filter((c) => !isObvious(c));
  const sentences = GROUPS.flatMap(({ handling, label, suffix }) => {
    const names = shown.filter((c) => HANDLING[c.status] === handling).map((c) => criterionName(c.field));
    return names.length ? [`${label}: ${names.join(", ")}${suffix ?? ""}.`] : [];
  });
  if (o.total_matches === 0) sentences.push(zeroMatchOffer(o));
  return sentences.join(" ");
}

function escapeCell(text: string): string {
  return text.replace(/\|/g, "\\|");
}

/** The request as the user wrote it, plus the covered place it was moved to. */
function requestCell(c: Case, o: SearchOutput): string {
  const query = escapeCell(c.query);
  return c.from ? `${query}<br>_Asked for ${escapeCell(c.from)}; searched ${escapeCell(o.place_label)}._` : query;
}

interface Row {
  c: Case;
  o: SearchOutput;
}

function totals(rows: Row[]): string[] {
  const has = (r: Row, h: Handling) => r.o.criteria.some((c) => HANDLING[c.status] === h);
  const every = rows.filter((r) => r.o.criteria.every((c) => c.status === "applied"));
  const zero = rows.filter((r) => r.o.total_matches === 0);
  const helped = zero.filter((r) => r.o.relaxation !== undefined || r.o.near_misses.length > 0);
  return [
    `**${rows.length} requests** ran against the committed demo data.`,
    `**${every.length}** had every ask applied as written.`,
    `**${rows.filter((r) => has(r, "approximated")).length}** had an ask approximated: a place widened to the covered metro, or a drive time estimated from distance.`,
    `**${rows.filter((r) => has(r, "not_checked")).length}** had an ask homefit could not check, because the listing data has no field for it. Every one comes back on the receipt marked not checked, never dropped in silence.`,
    `**${rows.filter((r) => has(r, "declined")).length}** had an ask declined on fair-housing grounds.`,
    `**${zero.length}** returned zero matches; **${helped.length}** of those came back with a relaxation to try or near misses to look at.`,
  ];
}

/**
 * Asks this table turned into filters: the row whose ask the bank moved from
 * "not checked" to "applied", and the field that moved it. `buildReport` throws
 * when a named row's receipt no longer shows that field applied, so the claim
 * below cannot outlive the code it describes.
 */
const CHANGED: { n: number; field: string; what: string; ask: string }[] = [
  { n: 15, field: "year_built_min", what: "built in or after a given year", ask: "built after 2000" },
  { n: 16, field: "days_on_market_min", what: "on the market at least a given number of days", ask: "sitting 60+ days" },
];

function whatChanged(rows: Row[]): string[] {
  return CHANGED.map(({ n, field, what, ask }) => {
    const row = rows.find((r) => r.c.n === n);
    const status = row?.o.criteria.find((c) => c.field === field)?.status;
    if (status !== "applied") {
      throw new Error(`query-bank-report: case #${n} no longer applies "${field}" (${status ?? "absent"}), so the "what changed" section would be false`);
    }
    return `\`${field}\` (${what}): row ${n}'s "${ask}" moved from not checked to applied.`;
  });
}

export function buildReport(): string {
  const rows: Row[] = BANK.map((c) => ({ c, o: run(c.input) }));
  const lines = [
    `# Query bank: ${rows.length} real requests and how homefit handled each`,
    "",
    "Every row below is a real request from the user research in `notes/research/04-user-needs.md`, run through the live `search_homes` on the committed demo listings. ChatGPT's job of turning a sentence into tool arguments is simulated: each case carries a hand-written tool input, so the table measures the search and its receipt rather than the model. The demo data covers Austin, TX and the SF Peninsula only, so a request set elsewhere was moved to a covered place with the same criteria, and its row notes the city originally asked for. Every cell is read off the receipt the tool returns, with the receipt's five statuses collapsed to four plain words: applied, approximated, not checked (`unverified` or `unsupported`) and declined. A free-text ask appears in the user's own words, in quotes. The rent-or-buy mode and a place that resolved exactly are left out of the last column, because every request states them. \"Homes found\" counts every match; the tool returns the best six of them.",
    "",
    "## Totals",
    "",
    ...totals(rows).map((t) => `- ${t}`),
    "",
    'Four more cases live only in `test/unit/query-bank.test.ts`, because none of them is a single search: #25 compares two homes on monthly cost at 10% down, #26 re-runs an earlier search with a lower price cap, and #28 ("any house in the US under $50k") and a Baltimore County request both fall outside coverage, so the tool returns no results and says where it does work.',
    "",
    "## Every request",
    "",
    "| # | Request, as the user wrote it | Homes found | How it was handled |",
    "|---|---|---|---|",
    ...rows.map(({ c, o }) => `| ${c.n} | ${requestCell(c, o)} | ${o.total_matches} | ${escapeCell(handledCell(o))} |`),
    "",
    "## What changed because of this table",
    "",
    "Two rows above asked for something every listing already carried, and the search had no field for it, so the receipt marked it not checked. Both are `search_homes` fields now:",
    "",
    ...whatChanged(rows).map((t) => `- ${t}`),
    "",
    'The rest of those two rows did not move. "Move-in ready, no fixer-uppers" is a read of the photos and the description, and a price-drop history is not in the listing data at all, so both still come back marked not checked.',
    "",
    "Generated by `scripts/query-bank-report.ts`. Regenerate with `npm run docs:query-bank`. `test/unit/query-bank-report.test.ts` fails if this file drifts from the script, so the table cannot go stale while the search changes under it.",
    "",
  ];
  return lines.join("\n");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const path = fileURLToPath(new URL("../docs/QUERY-BANK.md", import.meta.url));
  writeFileSync(path, buildReport());
  console.log(`wrote ${BANK.length} rows to docs/QUERY-BANK.md`);
}
