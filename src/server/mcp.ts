import { RESOURCE_MIME_TYPE, registerAppResource, registerAppTool } from "@modelcontextprotocol/ext-apps/server";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import * as z from "zod";
import { defaultSource, type ListingSource } from "../data/source.js";
import { compareHomes, getHome } from "../core/home.js";
import { estimateMonthly } from "../core/monthly.js";
import {
  compareOutputShape,
  detailOutputShape,
  monthlyInputShape,
  monthlyOutputShape,
  searchInputShape,
  searchOutputShape,
} from "../core/schemas.js";
import { searchHomes, searchSummary } from "../core/search.js";
import { WIDGET_HTML } from "../widget/html.js";

export const WIDGET_URI = "ui://homefit/app.html";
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
 * Resource metadata. No external domains: the map is a tile-free SVG.
 * preferredDisplayMode asks hosts to open results inline; it is not in the
 * ext-apps 1.7.5 spec types, so hosts that don't know it ignore it.
 */
export const WIDGET_RESOURCE_UI_META = {
  csp: { connectDomains: [], resourceDomains: [] },
  prefersBorder: true,
  preferredDisplayMode: "inline",
};

const usd = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function errorResult(message: string): CallToolResult {
  return { isError: true, content: [{ type: "text", text: message }] };
}

export function createServer(source: ListingSource = defaultSource): McpServer {
  const server = new McpServer({ name: "homefit", version: "1.0.0" });

  registerAppResource(
    server,
    "homefit-widget",
    WIDGET_URI,
    {
      title: "HomeFit results",
      description: "Home search results, home detail and side-by-side compare.",
      _meta: { ui: WIDGET_RESOURCE_UI_META },
    },
    async () => ({
      contents: [
        {
          uri: WIDGET_URI,
          mimeType: WIDGET_MIME,
          text: WIDGET_HTML,
          _meta: { ui: WIDGET_RESOURCE_UI_META },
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
        "Covers Austin TX and the SF Peninsula with DEMO DATA (synthetic listings). Say so when you present results.",
        "After it returns, reply in about two sentences: what was applied, what could not be checked, and the suggested relaxation if any. The widget shows the cards, so do not list them.",
      ].join(" "),
      inputSchema: searchInputShape,
      outputSchema: searchOutputShape,
      annotations: { title: "Search homes", ...READ_ONLY },
      _meta: widgetMeta("Searching homes…", "Homes found"),
    },
    async (args) => {
      const r = searchHomes(args, source);
      if (!r.ok) return errorResult(r.message);
      return { content: [{ type: "text", text: searchSummary(r.output) }], structuredContent: r.output };
    },
  );

  registerAppTool(
    server,
    "get_home",
    {
      title: "Get home details",
      description:
        "Full details for one home from search_homes results: itemized monthly cost, every check with its source and date. Use when the user asks about a specific home. Do not use to search.",
      inputSchema: { id: z.string().min(1).describe("Home id from search_homes, e.g. atx-rent-004.") },
      outputSchema: detailOutputShape,
      annotations: { title: "Get home details", ...READ_ONLY },
      _meta: widgetMeta("Opening home…", "Home details"),
    },
    async ({ id }) => {
      const r = getHome(id, source);
      if (!r.ok) return errorResult(r.message);
      const { home, monthly, checks } = r.output;
      const text = [
        `${home.address}, ${home.neighborhood}, ${home.city} ${home.state} ${home.zip} (DEMO DATA, not a real listing).`,
        `${home.mode === "rent" ? "Rent" : "Price"} $${home.price.toLocaleString("en-US")}. ${home.beds} bd / ${home.baths} ba${home.sqft ? `, ${home.sqft} sq ft` : ""}.`,
        `Monthly: ${usd(monthly.total)} (${Object.entries(monthly.parts)
          .filter(([, v]) => v > 0)
          .map(([k, v]) => `${k.replace(/_/g, " ")} ${usd(v)}`)
          .join(", ")}).`,
        `Checks: ${checks.map((c) => `${c.label}: ${c.value}`).join("; ")}.`,
      ].join("\n");
      return { content: [{ type: "text", text }], structuredContent: r.output };
    },
  );

  registerAppTool(
    server,
    "compare_homes",
    {
      title: "Compare homes",
      description:
        "Side-by-side comparison of 2 to 4 homes from search_homes results, with what each one gives up against the best in the set. Use when the user asks to compare or choose between specific homes.",
      inputSchema: {
        ids: z.array(z.string()).min(2).max(4).describe("2 to 4 home ids from search_homes."),
        commute_to: z.string().optional().describe("Optional place to compare drive times to, e.g. Stanford."),
      },
      outputSchema: compareOutputShape,
      annotations: { title: "Compare homes", ...READ_ONLY },
      _meta: widgetMeta("Comparing homes…", "Comparison ready"),
    },
    async ({ ids, commute_to }) => {
      const r = compareHomes(ids, commute_to, source);
      if (!r.ok) return errorResult(r.message);
      const o = r.output;
      const text = [
        "Comparison (DEMO DATA):",
        ...o.rows.map((row) => `${row.label}: ${row.values.join(" | ")}`),
        ...o.homes.map((h) => `${h.address} gives up: ${h.give_up.join("; ")}`),
      ].join("\n");
      return { content: [{ type: "text", text }], structuredContent: o };
    },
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
    async (args) => {
      const m = estimateMonthly(args);
      const p = m.parts;
      const text = [
        `Estimated ${usd(m.total)}/mo on a ${usd(args.price)} home (loan ${usd(m.loan_amount)}):`,
        `principal and interest ${usd(p.principal_interest)}, property tax ${usd(p.property_tax)}, insurance ${usd(p.insurance)}, PMI ${usd(p.pmi)}, HOA ${usd(p.hoa)}.`,
        `Assumptions: ${m.assumptions.join("; ")}.`,
      ].join(" ");
      return { content: [{ type: "text", text }], structuredContent: { ...m } };
    },
  );

  return server;
}
