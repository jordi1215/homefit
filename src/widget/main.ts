/**
 * The HomeFit widget: results, detail and compare views, plus a tile-free SVG
 * pin map in fullscreen.
 *
 * It talks to the host through the MCP Apps bridge (`App` from
 * @modelcontextprotocol/ext-apps): tool results arrive as
 * ui/notifications/tool-result, and actions go out as tools/call, ui/message,
 * ui/request-display-mode and ui/update-model-context. `window.openai` is a
 * legacy fallback, used only when no MCP Apps host answers.
 *
 * scripts/build-widget.ts bundles this file into src/widget/app.html.
 */
import { App } from "@modelcontextprotocol/ext-apps";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import type { CommuteAnchor, CompareOutput, DetailOutput, HomeCard, MatchChip, SearchInput, SearchOutput } from "../core/schemas.js";
import { notStatedWatch, SQFT_NOT_STATED, YEAR_BUILT_NOT_STATED, type Tag } from "../types.js";
import { TILE_ATTRIBUTION, TILE_HOST } from "../core/map-tiles.js";

type Output = SearchOutput | DetailOutput | CompareOutput;
type DisplayMode = "inline" | "fullscreen" | "pip";

/** The legacy ChatGPT globals this widget may fall back to. */
interface OpenAiGlobals {
  toolOutput?: unknown;
  displayMode?: DisplayMode;
  theme?: "light" | "dark";
  callTool?: (name: string, args: Record<string, unknown>) => Promise<CallToolResult>;
  sendFollowUpMessage?: (m: { prompt: string }) => Promise<void>;
  requestDisplayMode?: (m: { mode: DisplayMode }) => Promise<{ mode: DisplayMode }>;
  setWidgetState?: (s: unknown) => Promise<void>;
}
const legacy = (): OpenAiGlobals | undefined => (window as unknown as { openai?: OpenAiGlobals }).openai;

/* ---------- host adapter ---------- */

const CONNECT_TIMEOUT_MS = 3000;
let app: App | undefined;
let bridge: "connecting" | "mcp-apps" | "none" = "none";
let localDisplayMode: DisplayMode | undefined;

const host = {
  displayMode(): DisplayMode {
    if (localDisplayMode) return localDisplayMode;
    if (bridge === "mcp-apps") return (app?.getHostContext()?.displayMode as DisplayMode) ?? "inline";
    return legacy()?.displayMode ?? "inline";
  },
  theme(): string {
    if (bridge === "mcp-apps") return app?.getHostContext()?.theme ?? "light";
    return legacy()?.theme ?? "light";
  },
  canCallTools(): boolean {
    return bridge === "mcp-apps" || !!legacy()?.callTool;
  },
  async callTool(name: string, args: Record<string, unknown>): Promise<CallToolResult> {
    if (bridge === "mcp-apps" && app) return app.callServerTool({ name, arguments: args });
    const oa = legacy();
    if (oa?.callTool) return oa.callTool(name, args);
    throw new Error("no host");
  },
  sendMessage(text: string): void {
    if (bridge === "mcp-apps" && app) {
      app.sendMessage({ role: "user", content: [{ type: "text", text }] }).catch(() => {});
      return;
    }
    legacy()?.sendFollowUpMessage?.({ prompt: text });
  },
  async requestDisplayMode(mode: DisplayMode): Promise<void> {
    try {
      if (bridge === "mcp-apps" && app) localDisplayMode = (await app.requestDisplayMode({ mode })).mode as DisplayMode;
      else if (legacy()?.requestDisplayMode) localDisplayMode = (await legacy()!.requestDisplayMode!({ mode })).mode;
    } catch {
      /* the host said no; stay as we are */
    }
    render();
  },
  /** Tell the model what the widget shows, so "this one" and "these" resolve. */
  setContext(text: string, structured: Record<string, unknown>): void {
    if (bridge === "mcp-apps" && app) {
      app.updateModelContext({ content: [{ type: "text", text }], structuredContent: structured }).catch(() => {});
      return;
    }
    legacy()?.setWidgetState?.(structured);
  },
  setOpenHome(home: { id: string; address: string } | null): void {
    const text = home ? `The user opened ${home.address} (id ${home.id}) in the HomeFit widget.` : "The user went back to the HomeFit results list.";
    host.setContext(text, { open_home: home?.id ?? null });
  },
};

/* ---------- state ---------- */

const root = document.getElementById("root")!;
const state: {
  results: SearchOutput | null;
  data: Output | null;
  selected: string[];
  highlight: string | null;
  openNote: number | null;
  error: string | null;
  busy: boolean;
  lastKey: string | null;
} = { results: null, data: null, selected: [], highlight: null, openNote: null, error: null, busy: false, lastKey: null };

function accept(output: unknown): void {
  const o = output as Output | undefined;
  if (!o || typeof o !== "object" || !("view" in o)) return;
  // The bridge and the legacy globals can both deliver the same result.
  const key = JSON.stringify(o);
  if (key === state.lastKey) return;
  state.lastKey = key;
  state.error = null;
  if (o.view === "results") {
    state.results = o;
    state.selected = [];
    state.highlight = null;
    state.openNote = null;
  }
  state.data = o;
  render();
}

/**
 * One tool result, from the host or from this widget's own call, becomes either
 * a view or the error state. A failed call carries its message in `content` and
 * no `structuredContent`, so showing that message is the only way the user
 * learns why nothing appeared.
 */
function acceptResult(res: CallToolResult): string | undefined {
  const text = (res.content ?? []).map((c) => (c.type === "text" ? c.text : "")).join("\n");
  if (res.isError || !res.structuredContent) {
    state.error = text || "That didn't load. Ask in the chat instead.";
    // So a later identical result still renders: accept() skips a repeat.
    state.lastKey = null;
    render();
    return undefined;
  }
  accept(res.structuredContent);
  return text;
}

/** Calls a tool and shows its result. Resolves to the result's text, or undefined with state.error set when it failed. */
async function callTool(name: string, args: Record<string, unknown>): Promise<string | undefined> {
  if (!host.canCallTools()) {
    state.error = "This host can't open details from the widget. Ask in the chat instead.";
    render();
    return undefined;
  }
  state.busy = true;
  render();
  try {
    const res = await host.callTool(name, args);
    state.busy = false;
    return acceptResult(res);
  } catch {
    state.busy = false;
    state.error = "That didn't load. Try again or ask in the chat.";
    render();
    return undefined;
  }
}

/**
 * Opens the compare view for these homes with the search's criteria, so each
 * column gets its card's chips. A host that can't call tools gets the request
 * as a chat message instead.
 */
function compare(o: SearchOutput, homes: HomeCard[], fallback: string): void {
  if (!host.canCallTools()) {
    host.sendMessage(fallback);
    return;
  }
  const ids = homes.map((x) => x.id);
  const lead = "The user compared " + homes.map((x) => x.address + " (id " + x.id + ")").join(", ") + " in the HomeFit widget.";
  void callTool("compare_homes", { ids, criteria: o.echo }).then((text) =>
    host.setContext(
      text === undefined ? lead + " The compare failed: " + state.error + " The widget still shows the search results." : lead + " The widget now shows:\n" + text,
      text === undefined ? { compare: ids, failed: true } : { compare: ids },
    ),
  );
}

/**
 * Re-runs search_homes with changed criteria (a dropped filter, a nearby area)
 * and, once it returns, tells the model the new result: the tool's text plus
 * the counts and ids the widget now shows. A host that can't call tools gets
 * the request as a chat message instead.
 */
function research(args: SearchInput, fallback: string, note = fallback): void {
  if (!host.canCallTools()) {
    host.sendMessage(fallback);
    return;
  }
  const lead = "The user re-ran the search from the HomeFit widget: " + note;
  void callTool("search_homes", args).then((text) => {
    if (text === undefined) {
      host.setContext(lead + " It failed: " + state.error + " The widget still shows the previous results.", { search: args, failed: true });
      return;
    }
    const o = state.results!;
    host.setContext(lead + "\nThe widget now shows this result, replacing the earlier one:\n" + text, {
      total_matches: o.total_matches,
      shown: o.homes.map((h) => h.id),
      criteria: o.echo,
    });
  });
}

/* ---------- formatting ---------- */

const ESC: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ESC[c]!);
const usd = (n: number) => "$" + Math.round(n).toLocaleString("en-US");
const priceText = (h: { mode: string; price: number }) => (h.mode === "rent" ? usd(h.price) + "/mo" : usd(h.price));
const shortPrice = (h: HomeCard) =>
  h.mode === "rent" ? "$" + (h.price / 1000).toFixed(1) + "k" : h.price >= 1e6 ? "$" + (h.price / 1e6).toFixed(2) + "M" : "$" + Math.round(h.price / 1000) + "k";
/** A card's facts line: beds, baths, size and, when the listing gives it, the year built. */
const cardFacts = (h: HomeCard) => bedsText(h) + (h.yearBuilt ? " · built " + h.yearBuilt : "");
/** No listing source here has photos, so the square says what the home is and that there is no photo, rather than look like one failed to load. */
const photoTile = (h: HomeCard) =>
  '<div class="tile" aria-hidden="true">' + esc(h.propertyType) + '<span class="nophoto">no photo</span></div><div>';
const bedsText = (h: { beds: number; baths: number; sqft?: number }) =>
  (h.beds === 0 ? "Studio" : h.beds + " bd") + " · " + h.baths + " ba" + (h.sqft ? " · " + h.sqft.toLocaleString("en-US") + " sq ft" : "");
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const seen = (d: string) => {
  const p = d.split("-");
  return MONTHS[Number(p[1]) - 1] + " " + Number(p[2]);
};

/* ---------- views ---------- */

function header(data: Output, title: string): string {
  return (
    '<div class="head"><h1>' + esc(title) + '</h1><span class="demo" data-testid="demo-label">' + esc(data.data?.label ?? "Demo data, not for sale") + "</span></div>"
  );
}

function renderResults(o: SearchOutput): string {
  const fs = host.displayMode() === "fullscreen";
  let h = header(o, o.place_label);
  h +=
    '<div class="sub">' +
    o.total_matches +
    " match" +
    (o.total_matches === 1 ? "" : "es") +
    (o.homes.length < o.total_matches ? ", showing " + o.homes.length : "") +
    (o.hidden_stale ? " · hid " + o.hidden_stale + " not seen in 14+ days" : "") +
    " · data as of " +
    esc(seen(o.data.asOf)) +
    "</div>";
  h += '<div class="chips" data-testid="receipt">';
  o.criteria.forEach((c, i) => {
    h += '<button class="chip ' + esc(c.status) + '" data-chip="' + i + '" title="' + esc(c.status) + '">' + esc(c.ask) + "</button>";
  });
  h += "</div>";
  const note = state.openNote != null ? o.criteria[state.openNote] : undefined;
  if (note) h += '<div class="note" data-testid="chip-note"><b>' + esc(note.status) + ".</b> " + esc(note.note ?? "Applied as a filter.") + "</div>";
  if (o.relaxation) {
    const r = o.relaxation;
    h +=
      '<div class="relax" data-testid="relaxation">' +
      (r.field === "must_have_strict" && !r.also ? "Allowing homes that don't say" : "Dropping “" + esc(r.drop) + "”" + (r.also ? " and “" + esc(r.also.drop) + "”" : "")) +
      " adds " +
      r.adds +
      " home" +
      (r.adds === 1 ? "" : "s") +
      ".</div>";
  }
  if (o.nearby) {
    h += '<div class="relax" data-testid="nearby">' + esc(o.nearby.label) + " has " + o.nearby.matches + " that fit" + (o.nearby.matches === 1 ? "s" : "") + " the same search.</div>";
  }
  const misses = o.near_misses ?? [];
  if (!o.homes.length) {
    const hint = o.relaxation || o.nearby || misses.length ? "" : " Try a wider area or a higher budget.";
    h += '<div class="empty">No homes match all of that.' + hint + "</div>";
  }
  // Inline the map leads, Zillow-style: a short strip of price pins over the
  // cards. Fullscreen puts the tall one beside them instead. A result from a
  // server older than `commute_anchors` just has no anchor on it.
  const anchors = o.commute_anchors ?? [];
  const mini = fs ? "" : mapSvg(o.homes, anchors, MINI_MAP);
  if (mini) h += '<div class="map minimap" data-testid="minimap">' + mini + "</div>";
  h += '<div class="layout"><div class="cards" data-testid="cards">';
  const full = state.selected.length >= MAX_COMPARE;
  for (const [i, home] of o.homes.entries()) {
    const picked = state.selected.includes(home.id);
    const watch = firstWatch(home);
    h +=
      '<article class="card' + (state.highlight === home.id ? " hl" : "") + '" data-card="' + esc(home.id) + '">' +
      photoTile(home) +
      '<div class="price">' + esc(priceText(home)) + "</div>" +
      '<div class="facts">' + esc(cardFacts(home)) + "</div>" +
      '<div class="facts">' + esc(home.address) + " · " + esc(home.neighborhood) + "</div>" +
      whyChips(o, home, i) +
      (watch ? '<div class="watch" data-testid="watch-out">' + esc(watch) + "</div>" : "") +
      '<div class="meta">' + home.daysOnMarket + " days on market · seen " + esc(seen(home.lastSeenDate)) + " · " + esc(o.data.label) + "</div>" +
      "</div>" +
      '<div class="actions"><button data-view="' + esc(home.id) + '">View</button>' +
      '<label><input type="checkbox" data-pick="' + esc(home.id) + '"' + (picked ? " checked" : full && !picked ? " disabled" : "") + " /> Compare</label>" +
      pickNext(home.id) +
      "</div>" +
      "</article>";
  }
  h += "</div>";
  if (fs) h += '<div class="map" data-testid="map">' + mapSvg(o.homes, anchors, FULL_MAP) + "</div>";
  h += "</div>";
  if (misses.length) h += nearMissSection(o);
  const next = followUps(o);
  if (next.length) {
    h += '<div class="next" data-testid="follow-ups">';
    next.forEach((f, i) => (h += '<button data-follow="' + i + '" data-kind="' + f.kind + '">' + esc(f.label) + "</button>"));
    h += "</div>";
  }
  // No matches: nothing to compare, page through or map, so no bar.
  if (!o.homes.length) return h;
  h +=
    '<div class="bar">' +
    '<button class="primary" data-act="compare"' + (state.selected.length < 2 ? " disabled" : "") + ">Compare selected (" + state.selected.length + ")</button>" +
    (state.selected.length ? '<button data-act="clear-picks">Clear</button>' : "") +
    '<button data-act="others">Show others</button>' +
    (fs ? "" : '<button data-act="fullscreen">Map view</button>') +
    '<span class="pickhint" data-testid="bar-hint" role="status">' + esc(pickHint()) + "</span>" +
    "</div>";
  return h;
}

/** compare_homes takes 2 to 4 ids. */
const MAX_COMPARE = 4;

/** What ticking Compare does, said where the user is looking. */
function pickHint(): string {
  const n = state.selected.length;
  if (n === 0) return "Tick Compare on 2 to " + MAX_COMPARE + " homes to see them side by side.";
  if (n === 1) return "1 home picked. Pick one more to compare.";
  if (n >= MAX_COMPARE) return n + " homes picked, the most at once.";
  return n + " homes picked.";
}

/**
 * Next to the box the user just ticked: what to do next. One more pick needed
 * says so; two or more get the Compare button right there, since the bar can
 * sit a long scroll below.
 */
function pickNext(id: string): string {
  const last = state.selected.at(-1);
  if (id !== last) return "";
  const n = state.selected.length;
  if (n === 1) return '<span class="pickhint" data-testid="pick-hint" role="status">Pick one more to compare</span>';
  return '<button class="primary" data-act="compare" data-testid="pick-compare">Compare these ' + n + "</button>";
}

/**
 * Homes that miss one or two criteria. Never matches: a dashed card with no
 * Compare box, and each miss as a chip with the numbers.
 */
function nearMissSection(o: SearchOutput): string {
  let h =
    '<section class="nearmiss" data-testid="near-misses" aria-labelledby="nm-title">' +
    '<h2 id="nm-title">Close, but not a match</h2>' +
    '<div class="sub">These miss part of what you asked, so they are not counted above.</div>' +
    '<div class="cards">';
  for (const home of o.near_misses) {
    h +=
      '<article class="card near" data-near="' + esc(home.id) + '">' +
      photoTile(home) +
      '<div class="price">' + esc(priceText(home)) + "</div>" +
      '<div class="facts">' + esc(cardFacts(home)) + "</div>" +
      '<div class="facts">' + esc(home.address) + " · " + esc(home.neighborhood) + "</div>" +
      '<ul class="mchips" data-testid="miss-chips" aria-label="What it misses">' +
      home.misses.map((m) => '<li><span class="mchip miss" data-field="' + esc(m.field) + '">✗ ' + esc(m.label) + "</span></li>").join("") +
      "</ul>" +
      '<div class="meta">' + home.daysOnMarket + " days on market · seen " + esc(seen(home.lastSeenDate)) + " · " + esc(o.data.label) + "</div>" +
      "</div>" +
      '<div class="actions"><button data-view="' + esc(home.id) + '">View</button></div>' +
      "</article>";
  }
  return h + "</div></section>";
}

/** The "why it matched" chips the server picked for this home. Chips with a follow-up are buttons. */
function whyChips(o: SearchOutput, home: HomeCard, card: number): string {
  // A result from a server older than the chips has none; show the first reason instead.
  if (!home.matched?.length) return home.why_match[0] ? '<div class="why">' + esc(home.why_match[0]) + "</div>" : "";
  return chipList(home.matched, (c, j) => {
    const tap = chipTap(o, home, c);
    return tap && { key: card + ":" + j, kind: tap.kind, label: tap.label };
  });
}

/** A row of why-matched chips. A chip with a tap becomes a button. Result cards and compare columns share it. */
function chipList(chips: MatchChip[], tapFor?: (c: MatchChip, j: number) => { key: string; kind: string; label: string } | undefined): string {
  let h = '<ul class="mchips" data-testid="why-chips" aria-label="Why it matched">';
  chips.forEach((c, j) => {
    const text = c.label + (c.status === "met" ? " ✓" : "");
    const chip = '<span class="mchip ' + esc(c.status) + '" data-field="' + esc(c.field) + '">' + esc(text) + "</span>";
    const tap = tapFor?.(c, j);
    h += tap
      ? '<li><button class="mtap" data-mchip="' + esc(tap.key) + '" data-tap="' + esc(tap.kind) + '" aria-label="' + esc(text + ". " + tap.label) + '">' + chip + "</button></li>"
      : "<li>" + chip + "</li>";
  });
  return h + "</ul>";
}

/** The tag a "not stated" chip reports on, from its criterion field. */
function chipTag(field: string): Tag | undefined {
  if (field.startsWith("must_have:")) return field.slice("must_have:".length) as Tag;
  if (field === "pets:dog") return "dog_ok";
  if (field === "pets:cat") return "cat_ok";
  return undefined;
}

/** What "Does <address> confirm …?" asks for each tag. */
const CONFIRM: Record<Tag, string> = {
  fenced_yard: "a fenced yard",
  adu: "an ADU or guest unit",
  in_unit_laundry: "in-unit laundry",
  garage: "a garage",
  single_story: "that it is single story",
  pool: "a pool",
  home_office: "a home office",
  no_hoa: "that there is no HOA",
  new_roof: "a new roof",
  dog_ok: "that dogs are allowed",
  cat_ok: "that cats are allowed",
};

/** The watch-out line a "not stated" chip already shows, if any. */
function gapLine(c: MatchChip): string | undefined {
  if (c.status !== "not_stated") return undefined;
  if (c.field === "sqft_min") return SQFT_NOT_STATED;
  if (c.field === "year_built_min") return YEAR_BUILT_NOT_STATED;
  const tag = chipTag(c.field);
  return tag ? notStatedWatch(tag) : undefined;
}

/** The first watch-out that isn't a gap a chip on the same card already shows. */
function firstWatch(home: HomeCard): string | undefined {
  const shown = new Set((home.matched ?? []).map(gapLine).filter(Boolean));
  return home.watch_out.find((w) => !shown.has(w));
}

type ChipTap = { kind: "ask" | "tighten"; label: string; message: string; args?: SearchInput; note?: string };

/**
 * The follow-up a why-matched chip sends when tapped. A "not stated" must-have
 * or pet chip re-runs the search confirmed-only (must_have_strict), or asks
 * about that home where the host can't call tools; other "not stated" chips
 * ask. A met price, beds or commute chip tightens that criterion. Facts and
 * other met chips have none.
 */
function chipTap(o: SearchOutput, home: HomeCard, c: MatchChip): ChipTap | undefined {
  const e = o.echo;
  const where = " in " + o.place_label;
  const rest = ", same criteria otherwise.";
  if (c.status === "not_stated") {
    const tag = chipTag(c.field);
    const what =
      tag ? CONFIRM[tag]
      : c.field === "sqft_min" && e.sqft_min !== undefined ? "at least " + e.sqft_min.toLocaleString("en-US") + " sq ft"
      : c.field === "year_built_min" && e.year_built_min !== undefined ? "that it was built " + e.year_built_min + " or later"
      : c.field === "avoid_flood_zone" ? "that it is outside a high-risk flood zone"
      : undefined;
    if (!what) return undefined;
    const message = "Does " + home.address + " confirm " + what + "? If not, only show homes that confirm it.";
    if (!tag || !host.canCallTools()) return { kind: "ask", label: "Ask whether " + home.address + " confirms it", message };
    const must = e.must_have ?? [];
    const addTag = c.field.startsWith("must_have:") && !must.includes(tag);
    return {
      kind: "ask",
      label: "Show only homes that confirm " + what,
      message,
      args: { ...e, ...(addTag ? { must_have: [...must, tag] } : {}), must_have_strict: true },
      note: "show only homes whose listing confirms " + what + ".",
    };
  }
  if (c.status !== "met") return undefined;
  const rent = e.mode === "rent";
  if (c.field === "max_price" && e.max_price !== undefined) {
    const to = usd(roundDown(e.max_price * 0.9, rent ? 50 : 10_000)) + (rent ? "/mo" : "");
    return { kind: "tighten", label: "Show homes under " + to, message: "Show homes" + where + " under " + to + rest };
  }
  if (c.field === "max_monthly_cost" && e.max_monthly_cost !== undefined) {
    const to = usd(roundDown(e.max_monthly_cost * 0.9, 50)) + "/mo";
    return { kind: "tighten", label: "Show homes under " + to + " a month", message: "Show homes" + where + " under " + to + " a month" + rest };
  }
  if (c.field === "beds_min" && e.beds_min !== undefined) {
    const beds = e.beds_min + 1 + "+ bedrooms";
    return { kind: "tighten", label: "Show homes with " + beds, message: "Show homes" + where + " with " + beds + rest };
  }
  const commute = c.field.startsWith("commute:") ? e.commute?.find((x) => "commute:" + x.to === c.field) : undefined;
  if (commute && commute.max_minutes > 5) {
    const mins = commute.max_minutes - 5 + " min";
    return { kind: "tighten", label: "Show homes within " + mins + " of " + commute.to, message: "Show homes" + where + " within " + mins + " of " + commute.to + rest };
  }
  return undefined;
}

type FollowUp = { kind: "cheaper" | "drop" | "nearby" | "compare-top"; label: string; message: string; args?: SearchInput };

/** A short name for a criterion on a button: "the Stanford limit", "the price cap", else its receipt text. */
function shortDrop(o: SearchOutput, field: string, label: string): string {
  if (field.startsWith("commute:")) return "the " + field.slice("commute:".length) + " limit";
  if (field === "max_price") return o.echo.mode === "rent" ? "the rent cap" : "the price cap";
  if (field === "max_monthly_cost") return "the monthly cap";
  return label;
}

const roundDown = (n: number, step: number) => Math.max(step, Math.floor(n / step) * step);
const clip = (s: string, n: number) => (s.length <= n ? s : s.slice(0, n - 1).trimEnd() + "…");

/** One-tap next steps, built from the search that produced these results. Only the ones that apply. */
function followUps(o: SearchOutput): FollowUp[] {
  const out: FollowUp[] = [];
  const rent = o.echo.mode === "rent";
  const where = " in " + o.place_label;

  if (o.homes.length) {
    const step = rent ? 50 : 10_000;
    const per = rent ? "/mo" : "";
    const cap = o.echo.max_price ?? o.echo.max_monthly_cost;
    const capName = o.echo.max_price !== undefined ? (rent ? "rent" : "price") : "monthly cost";
    let message: string;
    if (cap !== undefined) {
      const lower = roundDown(cap * 0.9, o.echo.max_price !== undefined ? step : 50);
      const unit = o.echo.max_price !== undefined ? per : "/mo";
      message = "Show me cheaper homes" + where + ": same criteria, but " + capName + " up to " + usd(lower) + unit + " instead of " + usd(cap) + unit + ".";
    } else {
      const top = Math.max(...o.homes.map((x) => x.price));
      message = "Show me cheaper homes" + where + ": same criteria, but " + (rent ? "rent" : "price") + " up to " + usd(roundDown(top * 0.9, step)) + per + ".";
    }
    out.push({ kind: "cheaper", label: "Show cheaper", message });
  }

  if (o.relaxation) {
    const r = o.relaxation;
    const adds = " That should add " + r.adds + " home" + (r.adds === 1 ? "" : "s") + ".";
    // "Allow homes that don't say" keeps every must-have, so it leads the row.
    const allow = r.field === "must_have_strict" && !r.also;
    out.splice(
      allow ? 0 : out.length,
      0,
      allow
        ? {
            kind: "drop",
            label: "Allow homes that don't say",
            message: "Search again" + where + " and also show homes whose listing doesn't say, keeping every must-have." + adds,
            args: r.args,
          }
        : r.also
        ? {
            kind: "drop",
            label: "Drop " + clip(shortDrop(o, r.field, r.drop), 22) + " and " + clip(shortDrop(o, r.also.field, r.also.drop), 22),
            message: "Search again" + where + " without the “" + r.drop + "” and “" + r.also.drop + "” filters and keep everything else." + adds,
            args: r.args,
          }
        : {
            kind: "drop",
            label: "Drop the “" + clip(r.drop, 22) + "” filter",
            message: "Search again" + where + " without the “" + r.drop + "” filter and keep everything else." + adds,
            args: r.args,
          },
    );
  }

  if (o.nearby) {
    const n = o.nearby;
    out.push({
      kind: "nearby",
      label: "Search " + n.place + " (" + n.matches + " fit" + (n.matches === 1 ? "s" : "") + ")",
      message: "Search " + n.label + " instead, same criteria otherwise. It has " + n.matches + " home" + (n.matches === 1 ? "" : "s") + " that fit.",
      args: n.args,
    });
  }

  const n = Math.min(3, o.homes.length);
  if (n >= 2) {
    const top = o.homes.slice(0, n);
    out.push({ kind: "compare-top", label: "Compare top " + n, message: "Compare the top " + n + " homes: " + top.map((x) => x.address + " (" + x.id + ")").join(", ") + "." });
  }
  return out;
}

/* ---------- pin map ---------- */

/**
 * The box one pin map draws into. Both maps share the drawing code below: the
 * short one sits above the cards inline, the tall one beside them in fullscreen.
 */
type MapSpec = {
  /** viewBox size. */
  w: number;
  h: number;
  /** Space kept clear at the sides and the bottom. */
  pad: number;
  /** Space kept clear at the top, for the caption. */
  top: number;
  caption: string;
  /** Caption size in viewBox units, so it reads about the same in either box. */
  captionSize: number;
  /** One street tile's side in viewBox units: about 256 screen px at the size the map is shown. */
  tile: number;
};

// The caption shows only when the street tiles could not load, so the map still says what it is.
const FULL_MAP: MapSpec = { w: 600, h: 420, pad: 40, top: 40, caption: "Pin map: relative positions only, no streets", captionSize: 11, tile: 320 };
const MINI_MAP: MapSpec = { w: 600, h: 240, pad: 16, top: 28, caption: "Pin map: relative spots, no streets", captionSize: 15, tile: 384 };

const PIN_H = 22;
const PIN_GAP = 4;
const pillWidth = (label: string) => 8 + label.length * 7;

/**
 * Where a pin's center may sit, so its label never leaves the box or covers the
 * caption. The projection and the overlap pass both work in this rectangle, so
 * a pin that nothing pushed is never clamped, and only a real move draws a
 * leader line back to its spot.
 */
type PinBox = { left: number; right: number; top: number; bottom: number };

function pinBox(spec: MapSpec, labels: string[]): PinBox {
  const side = Math.max(spec.pad, Math.max(...labels.map(pillWidth)) / 2 + 2);
  return { left: side, right: spec.w - side, top: spec.top + PIN_H / 2, bottom: spec.h - Math.max(spec.pad, PIN_H / 2 + 2) };
}

/** One label on the map: a home's price, or a commute anchor's name. */
type Pin = {
  /** The home this pin marks. Absent on a commute anchor, which has no card. */
  home?: HomeCard;
  label: string;
  /** What a screen reader says for it. */
  name: string;
  /** The spot itself. The label may end up off it, to stay legible. */
  sx: number;
  sy: number;
  w: number;
  x: number;
  y: number;
};

/** The closest zoom: about a city block across a 400 px map, so a lone home still shows its streets. */
const MAX_ZOOM = 16;

/** Web Mercator, as a fraction of the world's width: the projection street tiles are drawn in. */
function mercator(lat: number, lng: number): { x: number; y: number } {
  const r = (Math.max(-85, Math.min(85, lat)) * Math.PI) / 180;
  return { x: (lng + 180) / 360, y: (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 };
}

/** Where the map looks: a whole zoom level, and the world position of the viewBox's top left corner. */
type View = { z: number; ox: number; oy: number; at: (lat: number, lng: number) => { x: number; y: number } };

/**
 * The closest whole zoom at which every point fits the pin box, centered on
 * them. A whole zoom keeps the street tiles sharp and lined up with the pins.
 */
function mapView(points: { lat: number; lng: number }[], box: PinBox, tile: number): View {
  const ms = points.map((p) => mercator(p.lat, p.lng));
  const xs = ms.map((m) => m.x);
  const ys = ms.map((m) => m.y);
  const spanX = Math.max(...xs) - Math.min(...xs);
  const spanY = Math.max(...ys) - Math.min(...ys);
  let z = MAX_ZOOM;
  while (z > 1 && (spanX * tile * 2 ** z > box.right - box.left || spanY * tile * 2 ** z > box.bottom - box.top)) z--;
  const world = tile * 2 ** z;
  const ox = ((Math.min(...xs) + Math.max(...xs)) / 2) * world - (box.left + box.right) / 2;
  const oy = ((Math.min(...ys) + Math.max(...ys)) / 2) * world - (box.top + box.bottom) / 2;
  return {
    z,
    ox,
    oy,
    at: (lat, lng) => {
      const m = mercator(lat, lng);
      return { x: m.x * world - ox, y: m.y * world - oy };
    },
  };
}

/** The street tiles that cover the viewBox, and only those: the tile policy bars fetching any the user is not looking at. */
function streetTiles(v: View, spec: MapSpec): string {
  const n = 2 ** v.z;
  let s = '<g class="tiles" aria-hidden="true">';
  for (let ty = Math.floor(v.oy / spec.tile); ty * spec.tile < v.oy + spec.h; ty++) {
    if (ty < 0 || ty >= n) continue;
    for (let tx = Math.floor(v.ox / spec.tile); tx * spec.tile < v.ox + spec.w; tx++) {
      const wrapped = ((tx % n) + n) % n;
      s +=
        '<image class="maptile" href="' + TILE_HOST + "/" + v.z + "/" + wrapped + "/" + ty + '.png" x="' + (tx * spec.tile - v.ox).toFixed(1) +
        '" y="' + (ty * spec.tile - v.oy).toFixed(1) + '" width="' + spec.tile + '" height="' + spec.tile + '"></image>';
    }
  }
  return s + "</g>";
}

/**
 * One pin map, drawn from the homes' own lat/lng over OpenStreetMap street
 * tiles, with the credit the tiles' policy asks for. Each home gets a price
 * pill that scrolls to its card; each commute anchor gets a dashed mark, so
 * "25 min to Stanford" has somewhere to point. If a tile fails to load, the
 * widget hides the tiles and the map reads as a plain pin map, captioned so.
 * Empty when no home has coordinates.
 */
function mapSvg(homes: HomeCard[], anchors: CommuteAnchor[], spec: MapSpec): string {
  const spots = homes.filter((h) => Number.isFinite(h.lat) && Number.isFinite(h.lng));
  if (!spots.length) return "";
  const box = pinBox(spec, [...anchors.map((a) => a.short), ...spots.map(shortPrice)]);
  const view = mapView([...spots, ...anchors], box, spec.tile);
  const at = view.at;
  // Anchors are placed first, so the price pills arrange themselves around them.
  const pins = placePins(
    [
      ...anchors.map((a): Pin => {
        const p = at(a.lat, a.lng);
        return { label: a.short, name: a.name, w: pillWidth(a.short), sx: p.x, sy: p.y, x: p.x, y: p.y - PIN_H };
      }),
      ...spots.map((home): Pin => {
        const label = shortPrice(home);
        const p = at(home.lat, home.lng);
        return { home, label, name: home.address + ", " + priceText(home), w: pillWidth(label), sx: p.x, sy: p.y, x: p.x, y: p.y };
      }),
    ],
    box,
  );
  const names = anchors.map((a) => a.name);
  let s =
    '<svg viewBox="0 0 ' + spec.w + " " + spec.h + '" role="group" aria-label="' +
    esc(
      "Map of " + spots.length + " home" + (spots.length === 1 ? "" : "s") + " by price, over an OpenStreetMap street map" +
        (names.length ? ". Commute anchor" + (names.length === 1 ? ": " : "s: ") + names.join(", ") : ""),
    ) +
    '">';
  s += streetTiles(view, spec);
  s += '<text class="nostreets" x="12" y="20" font-size="' + spec.captionSize + '" fill="currentColor" opacity=".6">' + esc(spec.caption) + "</text>";
  // A label moved off its spot keeps a mark there and a line back to it. An
  // anchor always shows its mark: the spot is the place, the label just names it.
  for (const p of pins) {
    const sx = p.sx.toFixed(1), sy = p.sy.toFixed(1);
    // Half a unit of float noise at the box's edge is not a move.
    const moved = Math.abs(p.x - p.sx) > 0.5 || Math.abs(p.y - p.sy) > 0.5;
    if (moved) s += '<line class="leader" x1="' + sx + '" y1="' + sy + '" x2="' + p.x.toFixed(1) + '" y2="' + p.y.toFixed(1) + '"></line>';
    if (!p.home) s += '<circle class="spot" cx="' + sx + '" cy="' + sy + '" r="5"></circle>';
    else if (moved) s += '<circle class="leader" cx="' + sx + '" cy="' + sy + '" r="3"></circle>';
  }
  // render() calls raisePin afterwards, which paints the highlighted pin last.
  for (const p of pins) {
    s +=
      (p.home
        ? '<g class="pin' + (state.highlight === p.home.id ? " hl" : "") + '" data-pin="' + esc(p.home.id) + '" role="button" tabindex="0" aria-label="' + esc(p.name) + '"'
        : '<g class="pin anchor" aria-hidden="true"') +
      ' transform="translate(' + p.x.toFixed(1) + "," + p.y.toFixed(1) + ')">' +
      '<rect x="' + -p.w / 2 + '" y="-11" width="' + p.w + '" height="22" rx="11"></rect>' +
      '<text text-anchor="middle" y="4">' + esc(p.label) + "</text></g>";
  }
  return s + '</svg><div class="attrib">' + esc(TILE_ATTRIBUTION) + "</div>";
}

/**
 * Moves pins whose labels would overlap. Each pin, in the order given, keeps
 * its spot if it is free, otherwise takes the first free spot on rings of 8
 * directions around it. Same input, same layout, so it is deterministic. In a
 * box too small for every label the last ones can still land on each other;
 * painting the highlighted one last keeps the one that matters readable.
 */
function placePins<T extends { x: number; y: number; w: number }>(pins: T[], box: PinBox): T[] {
  const placed: T[] = [];
  const hits = (x: number, y: number, w: number) =>
    placed.some((q) => Math.abs(q.x - x) < (q.w + w) / 2 + PIN_GAP && Math.abs(q.y - y) < PIN_H + PIN_GAP);
  const clampX = (x: number) => Math.min(Math.max(x, box.left), box.right);
  const clampY = (y: number) => Math.min(Math.max(y, box.top), box.bottom);
  for (const p of pins) {
    let x = clampX(p.x);
    let y = clampY(p.y);
    for (let ring = 1; hits(x, y, p.w) && ring <= 12; ring++) {
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4 + Math.PI / 2; // start straight down, then around
        const cx = clampX(p.x + Math.cos(a) * ring * (p.w / 2 + PIN_GAP));
        const cy = clampY(p.y + Math.sin(a) * ring * (PIN_H + PIN_GAP));
        if (!hits(cx, cy, p.w)) {
          x = cx;
          y = cy;
          break;
        }
      }
    }
    placed.push({ ...p, x, y });
  }
  return placed;
}

function renderDetail(o: DetailOutput): string {
  const home = o.home;
  let h = (state.results ? '<button data-act="back">← Back to results</button>' : "") + header(o, home.address);
  h += '<div class="sub">' + esc(home.neighborhood) + ", " + esc(home.city) + " " + esc(home.state) + " " + esc(home.zip) + "</div>";
  h +=
    '<div class="price" style="margin-top:8px">' + esc(priceText(home)) + '</div><div class="facts">' + esc(bedsText(home)) +
    (home.yearBuilt ? " · built " + home.yearBuilt : "") + " · " + esc(home.propertyType) + "</div>";
  for (const w of home.watch_out) h += '<div class="watch">' + esc(w) + "</div>";
  h += '<h2 style="font-size:14px;margin:14px 0 6px">Monthly cost: ' + esc(usd(o.monthly.total)) + '/mo</h2><div class="checks">';
  for (const [k, v] of Object.entries(o.monthly.parts)) {
    if (v > 0) h += "<span>" + esc(k.replace(/_/g, " ")) + "</span><span>" + esc(usd(v)) + "</span>";
  }
  h += '</div><div class="sub" style="margin-top:4px">' + o.monthly.assumptions.map(esc).join(" · ") + "</div>";
  h += '<h2 style="font-size:14px;margin:14px 0 6px">Checks</h2><div class="checks" data-testid="checks">';
  for (const c of o.checks) {
    h += "<span>" + esc(c.label) + "</span><span>" + esc(c.value) + "</span>";
    h +=
      '<span class="src">' +
      (c.status === "ok" ? esc(c.source) + ", " + esc(c.asOf) : c.status === "not_in_listing" ? "Not stated in the listing" : "Could not check") +
      "</span>";
  }
  h += "</div>";
  h += '<div class="bar"><button data-act="ask-home">Ask about this home</button></div>';
  return h;
}

/** "$2,450/mo rent" or "~$3,606/mo est." with what the estimate covers. */
function monthlyLine(x: CompareHome): string {
  if (x.mode === "rent") return usd(x.monthly.total) + "/mo";
  return "~" + usd(x.monthly.total) + "/mo";
}
function monthlyNote(x: CompareHome): string {
  if (x.mode === "rent") return "rent as listed";
  const has = (k: string) => (x.monthly.parts[k] ?? 0) > 0;
  const parts = ["mortgage at 20% down", "tax", "insurance"];
  if (has("pmi")) parts.push("PMI");
  if (has("hoa")) parts.push("HOA");
  return "est. " + parts.join(", ");
}

type CompareHome = CompareOutput["homes"][number];
type CompareFollowUp = { kind: "tour" | "more-like"; label: string; message: string };

/** Next steps under the compare view, built from the homes on screen. */
function compareFollowUps(o: CompareOutput): CompareFollowUp[] {
  const out: CompareFollowUp[] = [];
  const [first, second] = o.homes;
  if (first) {
    const gaps = first.matched.flatMap((c) => {
      if (c.status !== "not_stated") return [];
      const tag = chipTag(c.field);
      if (tag) return [CONFIRM[tag]];
      if (c.field === "sqft_min") return ["the square footage"];
      if (c.field === "year_built_min") return ["the year built"];
      return c.field === "avoid_flood_zone" ? ["the flood zone"] : [];
    });
    out.push({
      kind: "tour",
      label: "Tour-ready checklist for #1",
      message:
        "Make a tour-ready checklist for " + first.address + " (" + first.id + "): what to check in person and what to ask " +
        (first.mode === "rent" ? "before applying" : "before making an offer") + "." +
        (gaps.length ? " The listing doesn't confirm " + gaps.join(" or ") + "." : ""),
    });
  }
  if (second) {
    const traits = [
      (second.beds === 0 ? "studio" : second.beds + " bd") + " " + second.propertyType + " in " + second.neighborhood + ", " + second.city,
      (second.mode === "rent" ? "" : "about ") + usd(second.monthly.total) + "/mo",
    ];
    if (second.features.length) traits.push("with " + second.features.slice(0, 2).map((f) => f.toLowerCase()).join(" and "));
    out.push({
      kind: "more-like",
      label: "Show more like #2",
      message: "Show more homes like " + second.address + " (" + second.id + "): " + traits.join(", ") + ".",
    });
  }
  return out;
}

function renderCompare(o: CompareOutput): string {
  let h = (state.results ? '<button data-act="back">← Back to results</button>' : "") + header(o, "Compare " + o.homes.length + " homes");
  h += '<div class="sub">' + (o.with_criteria ? "Checked against your search · " : "") + "data as of " + esc(seen(o.data.asOf)) + "</div>";
  if (o.commute_note) h += '<div class="note" data-testid="compare-note">' + esc(o.commute_note) + "</div>";
  h += '<div class="cmp" data-testid="compare-homes">';
  o.homes.forEach((x, i) => {
    h +=
      '<article class="ccol" data-compare="' + esc(x.id) + '">' +
      '<div class="caddr"><span class="rank">#' + (i + 1) + "</span> " + esc(x.address) + "</div>" +
      '<div class="facts">' + esc(x.neighborhood) + " · " + esc(bedsText(x)) + "</div>" +
      '<div class="verdict" data-testid="verdict" data-basis="' + esc(x.verdict.basis) + '">' + esc(x.verdict.label) + "</div>" +
      '<div class="cost" data-testid="monthly"><b>' + esc(monthlyLine(x)) + '</b> <span class="sub">' + esc(monthlyNote(x)) + "</span></div>";
    for (const c of x.commute) h += '<div class="facts" data-testid="commute">~' + c.minutes + " min drive to " + esc(c.to) + " (est.)</div>";
    if (x.matched.length) h += chipList(x.matched);
    if (x.misses.length) h += '<div class="watch" data-testid="misses">Misses: ' + x.misses.map(esc).join(", ") + "</div>";
    h += '<div class="giveup"><b>Gives up:</b> ' + x.give_up.map(esc).join("; ") + "</div>";
    h += '<div class="meta">' + esc(o.data.label) + "</div></article>";
  });
  h += "</div>";
  h += '<div class="scroll"><table data-testid="compare"><thead><tr><th></th>';
  o.homes.forEach((_, i) => (h += "<th>#" + (i + 1) + "</th>"));
  h += "</tr></thead><tbody>";
  for (const r of o.rows) {
    h += "<tr><th>" + esc(r.label) + "</th>";
    r.values.forEach((v, i) => {
      h += '<td class="' + (r.best.includes(i) ? "best" : "") + '">' + esc(v) + "</td>";
    });
    h += "</tr>";
  }
  h += "</tbody></table></div>";
  const next = compareFollowUps(o);
  if (next.length) {
    h += '<div class="next" data-testid="compare-follow-ups">';
    next.forEach((f, i) => (h += '<button data-cfollow="' + i + '" data-kind="' + f.kind + '">' + esc(f.label) + "</button>"));
    h += "</div>";
  }
  return h;
}

function render(): void {
  document.documentElement.setAttribute("data-theme", host.theme() === "dark" ? "dark" : "light");
  document.body.classList.toggle("fullscreen", host.displayMode() === "fullscreen");
  const d = state.data;
  let h: string;
  if (d?.view === "detail") h = renderDetail(d);
  else if (d?.view === "compare") h = renderCompare(d);
  else if (d) h = renderResults(d);
  // Nothing to show and an error to show: the error is the whole view. Leaving
  // "Loading homes…" under it would say the opposite of what happened.
  else h = state.error ? "" : '<div class="empty">Loading homes…</div>';
  if (state.busy) h = '<div class="sub" role="status">Loading…</div>' + h;
  if (state.error) h = '<div class="note" role="alert" data-testid="error">' + esc(state.error) + "</div>" + h;
  root.innerHTML = h;
  // A street tile that does not load (blocked, offline, refused) turns that map back into the plain pin map.
  root.querySelectorAll("image.maptile").forEach((img) =>
    img.addEventListener("error", () => img.closest(".map")?.classList.add("notiles"), { once: true }),
  );
  raisePin(state.highlight);
  document.body.dataset.bridge = bridge;
}

/* ---------- events ---------- */

function setHighlight(id: string | null): void {
  if (!id || state.highlight === id) return;
  state.highlight = id;
  document.querySelectorAll("[data-card],[data-pin]").forEach((el) => {
    el.classList.toggle("hl", el.getAttribute("data-card") === id || el.getAttribute("data-pin") === id);
  });
  raisePin(id);
}

/**
 * Paints the highlighted pin last, so it stays readable where pins touch: SVG
 * has no z-index. Skipped while the pin has focus, because moving a node can
 * blur it.
 */
function raisePin(id: string | null): void {
  const pin = id ? root.querySelector('[data-pin="' + id + '"]') : null;
  if (pin && pin !== document.activeElement) pin.parentNode?.appendChild(pin);
}

/** A pin tap or Enter: highlight that home and bring its card into view. */
function showPin(id: string): void {
  setHighlight(id);
  document.querySelector('[data-card="' + id + '"]')?.scrollIntoView?.({ block: "nearest" });
}

root.addEventListener("click", (e) => {
  const t = (e.target as Element).closest("button,[data-pin],input") as HTMLElement | null;
  if (!t) return;
  const o = state.data;
  if (t.hasAttribute("data-chip")) {
    const i = Number(t.getAttribute("data-chip"));
    state.openNote = state.openNote === i ? null : i;
    render();
    return;
  }
  const viewId = t.getAttribute("data-view");
  if (viewId) {
    const home = state.results?.homes.find((x) => x.id === viewId) ?? state.results?.near_misses?.find((x) => x.id === viewId);
    if (home) host.setOpenHome(home);
    void callTool("get_home", { id: viewId });
    return;
  }
  const pinId = t.getAttribute("data-pin");
  if (pinId) {
    showPin(pinId);
    return;
  }
  const mchip = t.getAttribute("data-mchip");
  if (mchip !== null && o?.view === "results") {
    const [i, j] = mchip.split(":").map(Number);
    const home = o.homes[i!];
    const chip = home?.matched[j!];
    const tap = home && chip ? chipTap(o, home, chip) : undefined;
    if (tap?.args) research(tap.args, tap.message, tap.note);
    else if (tap) host.sendMessage(tap.message);
    return;
  }
  const follow = t.getAttribute("data-follow");
  if (follow !== null && o?.view === "results") {
    const f = followUps(o)[Number(follow)];
    if (f?.kind === "compare-top") compare(o, o.homes.slice(0, 3), f.message);
    else if (f?.args) research(f.args, f.message);
    else if (f) host.sendMessage(f.message);
    return;
  }
  const cfollow = t.getAttribute("data-cfollow");
  if (cfollow !== null && o?.view === "compare") {
    const f = compareFollowUps(o)[Number(cfollow)];
    if (f) host.sendMessage(f.message);
    return;
  }
  const pickId = t.getAttribute("data-pick");
  if (pickId) {
    const checked = (t as HTMLInputElement).checked;
    const at = state.selected.indexOf(pickId);
    if (checked && at < 0) state.selected.push(pickId);
    if (!checked && at >= 0) state.selected.splice(at, 1);
    render();
    return;
  }
  switch (t.getAttribute("data-act")) {
    case "back":
      host.setOpenHome(null);
      if (state.results) {
        state.data = state.results;
        render();
      }
      break;
    case "fullscreen":
      void host.requestDisplayMode("fullscreen");
      break;
    case "compare": {
      const r = state.results;
      const picked = r?.homes.filter((x) => state.selected.includes(x.id)) ?? [];
      if (r) compare(r, picked, "Compare " + picked.map((x) => x.address + " (" + x.id + ")").join(" and ") + ".");
      break;
    }
    case "clear-picks":
      state.selected = [];
      render();
      break;
    case "others":
      host.sendMessage("Show me other homes with the same criteria, excluding the ones already shown.");
      break;
    case "ask-home":
      if (o?.view === "detail") host.sendMessage("Tell me more about " + o.home.address + " (" + o.home.id + "). What should I watch out for?");
      break;
  }
});

// A pin is an SVG group, so Enter and Space do not click it by themselves.
root.addEventListener("keydown", (e) => {
  if (e.key !== "Enter" && e.key !== " ") return;
  const pinId = (e.target as Element).closest?.("[data-pin]")?.getAttribute("data-pin");
  if (!pinId) return;
  e.preventDefault();
  showPin(pinId);
});

// Pointing at a card or a pin, or tabbing into a card, lights up the other one.
const hover = (e: Event) => {
  const t = (e.target as Element).closest?.("[data-card],[data-pin]");
  if (t) setHighlight(t.getAttribute("data-card") ?? t.getAttribute("data-pin"));
};
root.addEventListener("mouseover", hover);
root.addEventListener("focusin", hover);

/* ---------- boot ---------- */

function startLegacy(): void {
  const oa = legacy();
  if (!oa) return;
  window.addEventListener("openai:set_globals", (e) => {
    const g = (e as CustomEvent<{ globals?: { toolOutput?: unknown; displayMode?: DisplayMode } }>).detail?.globals ?? {};
    if (g.displayMode) localDisplayMode = undefined;
    if (g.toolOutput) accept(g.toolOutput);
    else render();
  });
  if (oa.toolOutput) accept(oa.toolOutput);
}

async function startBridge(): Promise<void> {
  if (window.parent === window) return;
  app = new App({ name: "homefit-widget", version: "1.0.0" }, {}, { autoResize: true });
  app.ontoolresult = (r) => void acceptResult(r);
  app.onhostcontextchanged = (ctx) => {
    if (ctx.displayMode) localDisplayMode = undefined;
    render();
  };
  bridge = "connecting";
  try {
    await Promise.race([
      app.connect(),
      new Promise((_, reject) => setTimeout(() => reject(new Error("no MCP Apps host")), CONNECT_TIMEOUT_MS)),
    ]);
    bridge = "mcp-apps";
  } catch {
    bridge = "none";
    app = undefined;
  }
  render();
}

render();
startLegacy();
void startBridge();
