import { RESOURCE_MIME_TYPE, registerAppResource, registerAppTool } from "@modelcontextprotocol/ext-apps/server";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { dataNote, defaultSource, longDate, type ListingSource } from "../data/source.js";
import { compareHomes, getHome } from "../core/home.js";
import { estimateMonthly, type MonthlyInput } from "../core/monthly.js";
import {
  compareInputShape,
  compareOutputShape,
  detailOutputShape,
  idSchema,
  monthlyInputShape,
  monthlyOutputShape,
  searchToolInputSchema,
  searchOutputShape,
} from "../core/schemas.js";
import type { CompareOutput, SearchInput } from "../core/schemas.js";
import { searchHomes, searchSummary } from "../core/search.js";
import { errorResult, idFields, logged, searchArgFields, searchResultFields, stdoutSink, type LogSink } from "./telemetry.js";
import { WIDGET_HTML } from "../widget/html.js";
import { TILE_HOST } from "../core/map-tiles.js";
import { WIDGET_URI } from "../widget/version.js";

export { WIDGET_URI };
/** Served by api/icon.ts on the public deployment. */
export const ICON_URL = "https://homefit-theta.vercel.app/icon.png";
/** MCP Apps resource type: text/html;profile=mcp-app. */
export const WIDGET_MIME = RESOURCE_MIME_TYPE;

const READ_ONLY = { readOnlyHint: true, destructiveHint: false, openWorldHint: false, idempotentHint: true } as const;

/**
 * MCP Apps tool metadata. `_meta.ui.resourceUri` links the tool to the widget;
 * registerAppTool also writes the deprecated flat "ui/resourceUri" key for
 * older hosts. The openai/toolInvocation strings are ChatGPT status text only.
 */
const widgetMeta = (invoking: string, invoked: string) => ({
  ui: { resourceUri: WIDGET_URI },
  "openai/toolInvocation/invoking": invoking,
  "openai/toolInvocation/invoked": invoked,
});

/**
 * Resource metadata. The one outside domain is the street-tile host under the
 * pin map, as an image source; the widget makes no other request.
 * preferredDisplayMode asks hosts to open results inline; it is not in the
 * ext-apps 1.7.5 spec types, so hosts that don't know it ignore it.
 */
export const WIDGET_RESOURCE_UI_META = {
  csp: { connectDomains: [], resourceDomains: [TILE_HOST] },
  prefersBorder: true,
  preferredDisplayMode: "inline",
};

/**
 * The same CSP and border in the keys ChatGPT's Apps SDK documents, so the tile
 * host is allowed whichever set ChatGPT reads.
 */
export const WIDGET_RESOURCE_META = {
  ui: WIDGET_RESOURCE_UI_META,
  "openai/widgetCSP": { connect_domains: [], resource_domains: [TILE_HOST] },
  "openai/widgetPrefersBorder": true,
};

const usd0 = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
const usd = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** The text a non-widget host (or the model) reads: a verdict line per home, then the rows. */
export function compareSummary(o: CompareOutput): string {
  const lines = [
    `Comparing ${o.homes.length} homes (${dataNote(o.data)})${o.with_criteria ? ", checked against the search criteria" : ""}.`,
  ];
  o.homes.forEach((h, i) => {
    const parts = [
      `${h.verdict.label}.`,
      `Monthly ${h.mode === "rent" ? `${usd0(h.monthly.total)} rent` : `about ${usd0(h.monthly.total)} (est.)`}.`,
      ...h.commute.map((c) => `About ${c.minutes} min drive to ${c.to} (est.).`),
    ];
    if (h.matched.length) parts.push(`Matches: ${h.matched.map((c) => c.label).join(", ")}.`);
    if (h.misses.length) parts.push(`Misses: ${h.misses.join(", ")}.`);
    parts.push(`Gives up: ${h.give_up.join("; ")}.`);
    lines.push(`${i + 1}. [${h.id}] ${h.address}, ${h.neighborhood}: ${parts.join(" ")}`);
  });
  for (const row of o.rows) lines.push(`${row.label}: ${row.values.join(" | ")}`);
  if (o.commute_note) lines.push(o.commute_note);
  return lines.join("\n");
}

export function createServer(source: ListingSource = defaultSource, log: LogSink = stdoutSink): McpServer {
  const server = new McpServer({
    name: "homefit",
    title: "HomeFit",
    version: "1.0.0",
    icons: [{ src: ICON_URL, mimeType: "image/png", sizes: ["128x128"] }],
  });

  registerAppResource(
    server,
    "homefit-widget",
    WIDGET_URI,
    {
      title: "HomeFit results",
      description: "Home search results, home detail and side-by-side compare.",
      _meta: WIDGET_RESOURCE_META,
    },
    async () => ({
      contents: [
        {
          uri: WIDGET_URI,
          mimeType: WIDGET_MIME,
          text: WIDGET_HTML,
          _meta: WIDGET_RESOURCE_META,
        },
      ],
    }),
  );

  registerAppTool(
    server,
    "search_homes",
    {
      title: "Search homes",
      description: [
        "Find homes to rent or buy that match what the user described, and account for every criterion they gave.",
        "Use it whenever the user wants to see homes or apartments, or refines a previous search (cheaper, more beds, no HOA, show others).",
        "On a refinement, call it again with the full criteria from `echo` in the last result, changed as asked.",
        "Put anything that fits no field into other_requests in the user's words; never drop it. Do not invent listings or addresses: only report homes this tool returns.",
        "Ask at most one question first, and only if rent vs buy or the place is missing.",
        source.kind === "demo"
          ? "Covers Austin TX and the SF Peninsula with DEMO DATA (synthetic listings). Say so when you present results."
          : `Covers Austin TX, the SF Peninsula and the South Bay (Cupertino, Sunnyvale, San Jose) with real listings from a snapshot taken ${longDate(source.asOf)}. Say they are as of that date, not live, so price and availability need checking with the listing.`,
        "After it returns, reply in about two sentences: what was applied, what could not be checked, and the suggested relaxation if any. The widget shows the cards, so do not list them.",
      ].join(" "),
      inputSchema: searchToolInputSchema,
      outputSchema: searchOutputShape,
      annotations: { title: "Search homes", ...READ_ONLY },
      _meta: widgetMeta("Searching homes…", "Homes found"),
    },
    logged(log, "search_homes", (args: SearchInput) => {
      const fields = searchArgFields(args, source.all());
      const r = searchHomes(args, source);
      if (!r.ok) return { ok: false, kind: "place_not_covered", fields, result: errorResult(r.message) };
      return {
        ok: true,
        fields: { ...fields, ...searchResultFields(r.output) },
        result: { content: [{ type: "text", text: searchSummary(r.output) }], structuredContent: r.output },
      };
    }),
  );

  registerAppTool(
    server,
    "get_home",
    {
      title: "Get home details",
      description:
        "Full details for one home from search_homes results: itemized monthly cost, every check with its source and date. Use when the user asks about a specific home. Do not use to search.",
      inputSchema: { id: idSchema.describe("Home id from search_homes, e.g. atx-rent-004.") },
      outputSchema: detailOutputShape,
      annotations: { title: "Get home details", ...READ_ONLY },
      _meta: widgetMeta("Opening home…", "Home details"),
    },
    logged(log, "get_home", ({ id }: { id: string }) => {
      const r = getHome(id, source);
      if (!r.ok) return { ok: false, kind: "not_found", fields: idFields([id], 0), result: errorResult(r.message) };
      const { home, monthly, checks } = r.output;
      const text = [
        `${home.address}, ${home.neighborhood}, ${home.city} ${home.state} ${home.zip} (${r.output.data.kind === "demo" ? "DEMO DATA, not a real listing" : `${r.output.data.label}: check price and availability with the listing`}).`,
        `${home.mode === "rent" ? "Rent" : "Price"} $${home.price.toLocaleString("en-US")}. ${home.beds} bd / ${home.baths} ba${home.sqft ? `, ${home.sqft} sq ft` : ""}.`,
        `Monthly: ${usd(monthly.total)} (${Object.entries(monthly.parts)
          .filter(([, v]) => v > 0)
          .map(([k, v]) => `${k.replace(/_/g, " ")} ${usd(v)}`)
          .join(", ")}).`,
        `Checks: ${checks.map((c) => `${c.label}: ${c.value}`).join("; ")}.`,
      ].join("\n");
      return { ok: true, fields: idFields([id], 1), result: { content: [{ type: "text", text }], structuredContent: r.output } };
    }),
  );

  registerAppTool(
    server,
    "compare_homes",
    {
      title: "Compare homes",
      description: [
        "Help the user choose between 2 to 4 homes from search_homes results: a one-line verdict per home, estimated monthly cost, drive times, and what each one gives up against the best in the set.",
        "Use when the user asks to compare or choose between specific homes.",
        "Pass `criteria` as the `echo` from the search the homes came from, so each home is checked against it.",
      ].join(" "),
      inputSchema: compareInputShape,
      outputSchema: compareOutputShape,
      annotations: { title: "Compare homes", ...READ_ONLY },
      _meta: widgetMeta("Comparing homes…", "Comparison ready"),
    },
    logged(log, "compare_homes", ({ ids, commute_to, criteria }: { ids: string[]; commute_to?: string; criteria?: SearchInput }) => {
      // Which ids resolve says why a compare failed, so the error needs no kind of its own.
      const unique = [...new Set(ids)];
      const fields = { ...idFields(unique, unique.filter((id) => source.byId(id)).length), with_criteria: Boolean(criteria) };
      const r = compareHomes(ids, { commuteTo: commute_to, criteria }, source);
      if (!r.ok) return { ok: false, kind: "bad_ids", fields, result: errorResult(r.message) };
      return {
        ok: true,
        fields,
        result: { content: [{ type: "text", text: compareSummary(r.output) }], structuredContent: r.output },
      };
    }),
  );

  server.registerTool(
    "estimate_monthly_cost",
    {
      title: "Estimate monthly cost",
      description:
        "Itemized monthly cost of buying at a given price: principal and interest, property tax, insurance, PMI under 20% down, and HOA, with the assumptions used. Use for affordability questions, e.g. 'what would this cost a month with 10% down?'. Estimates only.",
      inputSchema: monthlyInputShape,
      outputSchema: monthlyOutputShape,
      annotations: { title: "Estimate monthly cost", ...READ_ONLY },
    },
    logged(log, "estimate_monthly_cost", (args: MonthlyInput) => {
      const m = estimateMonthly(args);
      const p = m.parts;
      const text = [
        `Estimated ${usd(m.total)}/mo on a ${usd(args.price)} home (loan ${usd(m.loan_amount)}):`,
        `principal and interest ${usd(p.principal_interest)}, property tax ${usd(p.property_tax)}, insurance ${usd(p.insurance)}, PMI ${usd(p.pmi)}, HOA ${usd(p.hoa)}.`,
        `Assumptions: ${m.assumptions.join("; ")}.`,
      ].join(" ");
      return { ok: true, fields: { state: args.state ?? "unset" }, result: { content: [{ type: "text", text }], structuredContent: { ...m } } };
    }),
  );

  return server;
}
