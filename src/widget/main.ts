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
import type { CompareOutput, DetailOutput, HomeCard, SearchOutput } from "../core/schemas.js";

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
  /** Tell the model which home is open, so "this one" resolves. */
  setOpenHome(home: { id: string; address: string } | null): void {
    if (bridge === "mcp-apps" && app) {
      const text = home ? `The user opened ${home.address} (id ${home.id}) in the HomeFit widget.` : "The user went back to the HomeFit results list.";
      app.updateModelContext({ content: [{ type: "text", text }], structuredContent: { open_home: home?.id ?? null } }).catch(() => {});
      return;
    }
    legacy()?.setWidgetState?.({ open_home: home?.id ?? null });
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

async function callTool(name: string, args: Record<string, unknown>): Promise<void> {
  if (!host.canCallTools()) {
    state.error = "This host can't open details from the widget. Ask in the chat instead.";
    render();
    return;
  }
  state.busy = true;
  render();
  try {
    const res = await host.callTool(name, args);
    state.busy = false;
    if (res.isError || !res.structuredContent) {
      state.error = (res.content?.[0] as { text?: string } | undefined)?.text ?? "No details came back.";
      render();
    } else accept(res.structuredContent);
  } catch {
    state.busy = false;
    state.error = "That didn't load. Try again or ask in the chat.";
    render();
  }
}

/* ---------- formatting ---------- */

const ESC: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ESC[c]!);
const usd = (n: number) => "$" + Math.round(n).toLocaleString("en-US");
const priceText = (h: { mode: string; price: number }) => (h.mode === "rent" ? usd(h.price) + "/mo" : usd(h.price));
const shortPrice = (h: HomeCard) =>
  h.mode === "rent" ? "$" + (h.price / 1000).toFixed(1) + "k" : h.price >= 1e6 ? "$" + (h.price / 1e6).toFixed(2) + "M" : "$" + Math.round(h.price / 1000) + "k";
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
    h +=
      '<div class="relax" data-testid="relaxation">Dropping “' +
      esc(o.relaxation.drop) +
      "” adds " +
      o.relaxation.adds +
      " home" +
      (o.relaxation.adds === 1 ? "" : "s") +
      '. <button data-act="relax">Drop it</button></div>';
  }
  if (!o.homes.length) h += '<div class="empty">No homes match all of that.' + (o.relaxation ? "" : " Try a wider area or a higher budget.") + "</div>";
  h += '<div class="layout"><div class="cards" data-testid="cards">';
  for (const home of o.homes) {
    const picked = state.selected.includes(home.id);
    h +=
      '<article class="card' + (state.highlight === home.id ? " hl" : "") + '" data-card="' + esc(home.id) + '">' +
      '<div class="tile" aria-hidden="true">' + esc(home.propertyType) + "</div><div>" +
      '<div class="price">' + esc(priceText(home)) + "</div>" +
      '<div class="facts">' + esc(bedsText(home)) + "</div>" +
      '<div class="facts">' + esc(home.address) + " · " + esc(home.neighborhood) + "</div>" +
      (home.why_match[0] ? '<div class="why">' + esc(home.why_match[0]) + "</div>" : "") +
      (home.watch_out[0] ? '<div class="watch" data-testid="watch-out">' + esc(home.watch_out[0]) + "</div>" : "") +
      '<div class="meta">' + home.daysOnMarket + " days on market · seen " + esc(seen(home.lastSeenDate)) + " · " + esc(o.data.label) + "</div>" +
      "</div>" +
      '<div class="actions"><button data-view="' + esc(home.id) + '">View</button>' +
      '<label><input type="checkbox" data-pick="' + esc(home.id) + '"' + (picked ? " checked" : "") + " /> Compare</label></div>" +
      "</article>";
  }
  h += "</div>";
  if (fs) h += '<div class="map" data-testid="map">' + mapSvg(o.homes) + "</div>";
  h += "</div>";
  h +=
    '<div class="bar">' +
    '<button class="primary" data-act="compare"' + (state.selected.length < 2 ? " disabled" : "") + ">Compare selected (" + state.selected.length + ")</button>" +
    '<button data-act="cheaper">Show cheaper</button>' +
    '<button data-act="others">Show others</button>' +
    (fs ? "" : '<button data-act="fullscreen">Map view</button>') +
    "</div>";
  return h;
}

/** Tile-free pin map: relative positions only, so it needs no external domains. */
function mapSvg(homes: HomeCard[]): string {
  if (!homes.length) return "";
  const W = 600, H = 420, pad = 40;
  const lats = homes.map((x) => x.lat), lngs = homes.map((x) => x.lng);
  const minLat = Math.min(...lats), maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs), maxLng = Math.max(...lngs);
  const spanLat = Math.max(maxLat - minLat, 0.01), spanLng = Math.max(maxLng - minLng, 0.01);
  let s = '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Map of results (positions only, no streets)">';
  s += '<text x="12" y="20" font-size="11" fill="currentColor" opacity=".6">Pin map: relative positions only, no streets</text>';
  for (const home of homes) {
    const x = pad + ((home.lng - minLng) / spanLng) * (W - 2 * pad);
    const y = pad + ((maxLat - home.lat) / spanLat) * (H - 2 * pad);
    const label = shortPrice(home);
    const w = 8 + label.length * 7;
    s +=
      '<g class="pin' + (state.highlight === home.id ? " hl" : "") + '" data-pin="' + esc(home.id) + '" transform="translate(' + x.toFixed(1) + "," + y.toFixed(1) + ')">' +
      '<rect x="' + -w / 2 + '" y="-11" width="' + w + '" height="22" rx="11"></rect>' +
      '<text text-anchor="middle" y="4">' + esc(label) + "</text></g>";
  }
  return s + "</svg>";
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

function renderCompare(o: CompareOutput): string {
  let h = (state.results ? '<button data-act="back">← Back to results</button>' : "") + header(o, "Compare " + o.homes.length + " homes");
  h += '<div class="scroll"><table data-testid="compare"><thead><tr><th></th>';
  for (const x of o.homes) h += "<th>" + esc(x.address) + '<div class="sub">' + esc(x.neighborhood) + "</div></th>";
  h += "</tr></thead><tbody>";
  for (const r of o.rows) {
    h += "<tr><th>" + esc(r.label) + "</th>";
    r.values.forEach((v, i) => {
      h += '<td class="' + (r.best.includes(i) ? "best" : "") + '">' + esc(v) + "</td>";
    });
    h += "</tr>";
  }
  h += "<tr><th>What you give up</th>";
  for (const x of o.homes) h += "<td>" + x.give_up.map(esc).join("<br>") + "</td>";
  h += "</tr></tbody></table></div>";
  return h;
}

function render(): void {
  document.documentElement.setAttribute("data-theme", host.theme() === "dark" ? "dark" : "light");
  document.body.classList.toggle("fullscreen", host.displayMode() === "fullscreen");
  const d = state.data;
  let h: string;
  if (!d) h = '<div class="empty">Loading homes…</div>';
  else if (d.view === "detail") h = renderDetail(d);
  else if (d.view === "compare") h = renderCompare(d);
  else h = renderResults(d);
  if (state.busy) h = '<div class="sub" role="status">Loading…</div>' + h;
  if (state.error) h = '<div class="note" role="alert">' + esc(state.error) + "</div>" + h;
  root.innerHTML = h;
  document.body.dataset.bridge = bridge;
}

/* ---------- events ---------- */

function setHighlight(id: string | null): void {
  if (!id || state.highlight === id) return;
  state.highlight = id;
  document.querySelectorAll("[data-card],[data-pin]").forEach((el) => {
    el.classList.toggle("hl", el.getAttribute("data-card") === id || el.getAttribute("data-pin") === id);
  });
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
    const home = state.results?.homes.find((x) => x.id === viewId);
    if (home) host.setOpenHome(home);
    void callTool("get_home", { id: viewId });
    return;
  }
  const pinId = t.getAttribute("data-pin");
  if (pinId) {
    setHighlight(pinId);
    document.querySelector('[data-card="' + pinId + '"]')?.scrollIntoView?.({ block: "nearest" });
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
      const picked = state.results?.homes.filter((x) => state.selected.includes(x.id)) ?? [];
      host.sendMessage("Compare " + picked.map((x) => x.address + " (" + x.id + ")").join(" and ") + ".");
      break;
    }
    case "cheaper":
      host.sendMessage("Show me cheaper homes with the same criteria.");
      break;
    case "others":
      host.sendMessage("Show me other homes with the same criteria, excluding the ones already shown.");
      break;
    case "relax":
      if (o?.view === "results" && o.relaxation) host.sendMessage("Drop “" + o.relaxation.drop + "” and search again.");
      break;
    case "ask-home":
      if (o?.view === "detail") host.sendMessage("Tell me more about " + o.home.address + " (" + o.home.id + "). What should I watch out for?");
      break;
  }
});

root.addEventListener("mouseover", (e) => {
  const t = (e.target as Element).closest("[data-card],[data-pin]");
  if (t) setHighlight(t.getAttribute("data-card") ?? t.getAttribute("data-pin"));
});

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
  app.ontoolresult = (r) => accept(r.structuredContent);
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
