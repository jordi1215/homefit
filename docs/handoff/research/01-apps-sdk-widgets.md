# ChatGPT app widgets: technical reference for homefit (as of Dec 9, 2026)

Status: every claim is from a page I fetched; raw copies are in `/workspace/homefit-research/src/`. The section 6 example was compiled with `tsc --strict` and smoke-tested over raw JSON-RPC and the MCP Inspector CLI on Dec 9, 2026 (working copy: `/workspace/homefit-research/example-verify/`). It has not been rendered in live ChatGPT.

## 0. What changed recently (read first)

1. **"Apps SDK" is now "Plugins".** `developers.openai.com/apps-sdk` 301-redirects to `/plugins`. Docs now live at `/plugins/...`; append `.md` for markdown. Index: https://developers.openai.com/plugins/llms.txt. In ChatGPT you add a server at https://chatgpt.com/plugins > plus > "Add custom MCP server" > "Create as a plugin", then install it and type `@` in a new chat (https://developers.openai.com/plugins/deploy/connect-chatgpt.md). The phrase "developer mode" appears nowhere in the current docs I fetched.
2. **MCP Apps is the primary path; `window.openai` is "legacy".** The reference page says: "For new MCP apps, follow the MCP Apps UI and OpenAI MCP extensions specifications... This page documents the legacy `window.openai` API" (https://developers.openai.com/plugins/reference.md). ChatGPT became "fully compatible with the MCP Apps spec" on 2026-02-22 (https://developers.openai.com/plugins/changelog.md). Keep `window.openai` only for things MCP Apps lacks, such as `setWidgetState`.
3. **Mime type:** the current docs use `text/html;profile=mcp-app` everywhere. The string `skybridge` appears nowhere in the current docs. The old `text/html+skybridge` is still used in OpenAI's example repo (`pizzaz_server_node`, `kitchen_sink_server_node`, plus `openai/outputTemplate`), last pushed 2026-04-15 (https://github.com/openai/openai-apps-sdk-examples). Only `mcp_app_basics_node` uses the new style (`registerAppTool`, `registerAppResource`, `RESOURCE_MIME_TYPE`). Use the new mime type. I did not test whether ChatGPT still accepts the old one.
4. **Widget origin migration, deadline Dec 15, 2026** (6 days away). The widget iframe origin becomes `https://mcp-endpoint-<first 32 hex of SHA-256 of the exact MCP URL>.web-sandbox.oaiusercontent.com`. `_meta.ui.domain` no longer picks the subdomain. `localStorage` and IndexedDB reset. Add the new origin to any CORS allowlist or `frame-ancestors` policy. Read the origin from the host wrapper attribute `data-mcp-app-origin-generated`. Sources: https://developers.openai.com/plugins/guides/widget-origin-migration.md and the changelog entry dated 2026-11-30.
5. **Deprecated:** `_meta["openai/visibility"]` (2026-07-21). Use `_meta.ui.visibility`. `openai/outputTemplate`, `openai/widgetAccessible`, `openai/widgetCSP`, `openai/widgetDomain` and `openai/widgetPrefersBorder` are "compatibility aliases" (reference page).
6. **Other recent changes (changelog):**
   - 2026-05-27: `toolResponseMetadata` now holds the full result envelope including `_meta`. Approval-gated tools get their input via `ui/notifications/tool-input`, so `toolInput` can be null at first.
   - 2026-05-28: host CSS variables arrive in `hostContext.styles.variables`.
   - 2026-05-26: ChatGPT reads MCP server `instructions`.
   - 2026-05-06: declare `outputSchema` for tools that return `structuredContent`.
   - 2026-02-02: `openExternal({redirectUrl:false})`, `setOpenInAppUrl`, `sendFollowUpMessage({scrollToBottom})`.
   - 2026-01-15: `_meta["openai/session"]` on tool calls.
7. **Package versions:**
   - npm `@modelcontextprotocol/ext-apps` `latest` is **2.0.4** (a 2.1.0 GitHub release also exists). 2.x needs the new split packages `@modelcontextprotocol/server` and `client` plus **zod 4** (release notes: https://github.com/modelcontextprotocol/ext-apps/releases). OpenAI's docs still pin `ext-apps ^1.0.1`, `@modelcontextprotocol/sdk ^1.20.2` and zod 3 (https://developers.openai.com/plugins/build/app-quickstart.md).
   - The wire protocol is unchanged between 1.x and 2.x. `@modelcontextprotocol/sdk` is at 1.32.2 and its ext-apps 1.x peer range is `^1.29.0`.
   - **Pin `ext-apps@^1.7.5` with `sdk@^1.32`.** A bare `npm i @modelcontextprotocol/ext-apps` pulls 2.x and breaks the sdk 1.x setup. This is from npm registry metadata I queried.
8. **Docs disagree on pip:** the UI guidelines describe picture-in-picture. OpenAI's MCP extensions spec says "ChatGPT supports `inline` and `fullscreen`, but not `pip`" (https://github.com/openai/mcp-extensions/blob/main/docs/spec.md). Don't plan on pip.

## 1. Widget API: MCP Apps standard vs `window.openai`

Mapping table: https://developers.openai.com/plugins/build/chatgpt-ui.md ("Prefer shared fields and methods"). The widget talks JSON-RPC over `postMessage`. `@modelcontextprotocol/ext-apps` `App` wraps it. Methods exist on `App` in v1.7.5 (source: https://github.com/modelcontextprotocol/ext-apps/blob/v1.7.5/src/app.ts).

| Need | MCP Apps (use first) | `window.openai` alias |
|---|---|---|
| tool input | `ui/notifications/tool-input` (`app.ontoolinput`) | `toolInput` |
| tool result | `ui/notifications/tool-result` (`app.ontoolresult`) | `toolOutput` = `structuredContent` |
| widget-only `_meta` | `result._meta` in the same notification | `toolResponseMetadata` |
| call a tool | `tools/call` (`app.callServerTool`) | `callTool(name,args)` |
| post a user message | `ui/message` (`app.sendMessage`) | `sendFollowUpMessage({prompt, scrollToBottom})` |
| change display mode | `ui/request-display-mode` (`app.requestDisplayMode`) | `requestDisplayMode({mode})` |
| open link | `ui/open-link` (`app.openLink`) | `openExternal({href, redirectUrl})` |
| tell model about UI state | `ui/update-model-context` (`app.updateModelContext`) | none |
| theme, locale, size | `hostContext` (`theme`, `locale`, `displayMode`, `containerDimensions.maxHeight`, `safeAreaInsets`, `styles.variables`) plus `ui/notifications/host-context-changed` | `theme`, `locale`, `displayMode`, `maxHeight`, `safeArea` globals plus the `openai:set_globals` event |
| size changes | `ui/notifications/size-changed` (`app.sendSizeChanged`) | `notifyIntrinsicHeight` |
| persisted widget state | no standard equivalent | `widgetState` and synchronous `setWidgetState(s)` |
| other ChatGPT-only | none | `requestModal`, `requestClose`, `setOpenInAppUrl`, `uploadFile`, `selectFiles`, `getFileDownloadUrl`, `requestCheckout`, `view`, `userAgent` |

Sources: spec https://github.com/modelcontextprotocol/ext-apps/blob/main/specification/2026-01-26/apps.mdx (stable, 2026-01-26); `window.openai` list https://developers.openai.com/plugins/reference.md.

Notes:
- `setWidgetState` is synchronous. Call it after every meaningful change. It belongs to one rendered widget instance. It is not a source of truth or durable storage (chatgpt-ui.md, "Manage state"). For favorites that must survive, also call a server tool.
- `openai:set_globals` is a `CustomEvent` with `detail.globals`. The reference page has a `useOpenAiGlobal` hook built on it.
- Feature-detect `window.openai?.setWidgetState` and don't branch on host name (chatgpt-ui.md).
- `ui/initialize` sends `appInfo`, `appCapabilities` and `protocolVersion: "2026-01-26"`, then `ui/notifications/initialized`. `App.connect()` does this for you.

## 2. `structuredContent` vs `content` vs `_meta`

From https://developers.openai.com/plugins/reference.md ("Tool results"):

| Field | Who sees it |
|---|---|
| `structuredContent` | the model AND the widget. It must match `outputSchema`. Keep it concise: "the model reads them verbatim". |
| `content` | the model AND the widget. Use a short text summary. |
| `_meta` | the widget only, hidden from the model. Only `structuredContent` and `content` appear in the transcript. |

- No numeric size limit is documented in anything I fetched. Treat everything in `structuredContent` as token cost.
- Put IDs and the few fields the model needs to reason about (price, beds, one-line why-matched) in `structuredContent`. Put photos arrays, polygons, long descriptions and full detail in `_meta`.
- Don't put secrets, tokens, diagnostics or IDs like session or trace IDs in results (https://developers.openai.com/plugins/guides/security-privacy.md).
- `_meta` is hidden from the model, "not a substitute for authorization" (build/mcp-server.md).
- Host-provided `_meta` on tool calls: `openai/locale`, `openai/userLocation` (coarse, hints only), `openai/session`, `openai/subject`. `openai/widgetSessionId` comes on results.

## 3. Tool and resource descriptor metadata

Tool descriptor `_meta` (reference.md):
- `ui.resourceUri`: links the tool to the widget (alias `openai/outputTemplate`).
- `ui.visibility`: `["model","app"]` by default. Use `["app"]` for tools only the widget calls, such as favorites or refresh. This replaces `openai/widgetAccessible`. The spec says hosts must hide `app`-only tools from the model and reject app calls to `model`-only tools.
- `openai/toolInvocation/invoking` and `/invoked`: status strings, **64 characters max** each.
- `securitySchemes`, `openai/fileParams`, `openai/profile`.

Annotations (reference.md and plugin-guidelines section 6.3):
- `readOnlyHint`, `destructiveHint` and `openWorldHint` must be **explicit booleans** on every tool. `idempotentHint` is optional.
- `search_homes`: `readOnlyHint:true, destructiveHint:false`. For `openWorldHint`, the docs say true for the open internet or open-ended entities, and a bounded catalog may be false. A listings-API search is a judgment call. Pick one and be consistent.
- A save-favorite tool that writes to your server has `readOnlyHint:false, destructiveHint:false`.

Resource `_meta` (on the `contents` item from `resources/read`):
- `ui.prefersBorder`.
- `ui.csp`.
- `ui.domain`: **required for submission with UI**. Keep it your app domain, not the generated origin.
- `openai/widgetDescription`: a summary shown to the model, which cuts redundant narration.
- `openai/ui.availableDisplayModes` and `preferredDisplayMode`.

**Display-mode trap** (https://github.com/openai/mcp-extensions/blob/main/docs/spec.md): if `availableDisplayModes` lists both `inline` and `fullscreen`, ChatGPT defaults to FULLSCREEN unless `preferredDisplayMode` says otherwise. For an inline carousel, either set `preferredDisplayMode:"inline"` or omit `openai/ui` (which keeps legacy inline).

Server instructions: ChatGPT reads MCP `instructions` from initialize (changelog 2026-05-26). Use them for cross-tool workflow like "search_homes, then show_homes".

## 4. Mime type, CSP, domain

- Resource mime type: `text/html;profile=mcp-app`. Import `RESOURCE_MIME_TYPE` from `@modelcontextprotocol/ext-apps/server`. The resource URI must start with `ui://`. Treat the URI as a cache key and publish a new URI (for example `ui://homefit/carousel-v2.html`) after breaking changes (chatgpt-ui.md).
- Default CSP when `ui.csp` is omitted (spec): `default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' data:; connect-src 'none'`. Nested frames are blocked.
- Standard fields (camelCase, `_meta.ui.csp`):
  - `connectDomains`: fetch, XHR, WebSocket.
  - `resourceDomains`: images, scripts, styles, fonts, media. Wildcard subdomains like `https://*.example.com` are allowed.
  - `frameDomains`: iframes. This needs review justification.
  - `baseUriDomains`.
- Legacy `openai/widgetCSP` uses snake_case: `connect_domains`, `resource_domains`, `frame_domains`, `redirect_domains`. **`redirect_domains` (for `openExternal`) has no standard equivalent. Set it via `_meta["openai/widgetCSP"].redirect_domains`.**
- CSP fields only allow destinations. They do not set CORS on your API or `frame-ancestors` on embedded pages (chatgpt-ui.md, "Content security policy").
- **Listing images:** put the image CDN origins in `resourceDomains`. `data:` images work by default. If photos come from a third-party listing CDN you don't control, list it explicitly, and check the data licence.
- **Map tiles:** OpenAI's Pizzaz map example (`src/pizzaz/index.jsx`) uses `mapbox-gl` with `style: "mapbox://styles/mapbox/streets-v12"` and a hard-coded access token. **Its servers (`pizzaz_server_node/src/server.ts`, `pizzaz_server_python/main.py`) declare no CSP at all.** They use only legacy `openai/outputTemplate`, `openai/widgetAccessible` and the skybridge mime type. So OpenAI's own map example gives no tile-domain allowlist to copy, and it predates the current guidance to "declare the exact domains". For homefit, based on the spec's CSP mapping (unverified in ChatGPT):
  - Tile, style, glyph and sprite fetches go in `connectDomains`. For Mapbox: `https://api.mapbox.com`, `https://events.mapbox.com`. For OpenFreeMap or MapLibre: `https://tiles.openfreemap.org`.
  - The same origins go in `resourceDomains` for image tiles and CSS.
  - The spec's default CSP has no `worker-src`, so map libraries that spawn `blob:` workers may fail. Test a map in ChatGPT early.
  - Fallbacks: a static map image (an image origin in `resourceDomains`), or open a map only in fullscreen.

## 5. Design guidelines

From https://developers.openai.com/plugins/concepts/ui-guidelines.md:
- **Inline card:**
  - For a single action, decision or small structured data.
  - At most **two actions** (one primary, one optional secondary).
  - **No deep navigation, tabs or multiple views.**
  - **No nested scrolling.** The card auto-fits its content.
  - Don't duplicate ChatGPT inputs.
  - Include a title for document-like cards, plus "Expand" to fullscreen and "Show more".
- **Inline carousel:**
  - For a small list of similar, visual items.
  - **3-8 items.**
  - Every item has an image, a title and metadata of at most 2 lines (the same page also says 3 lines max).
  - At most one CTA per item.
  - A consistent hierarchy.
  - A badge is optional.
- **Fullscreen:**
  - For maps, editing canvases and "browsing detailed content (for example, real estate listings, menus)".
  - The ChatGPT composer stays overlaid, so the UI must work with conversational prompts.
- **PiP:** for live sessions and games. Skip it (see section 0, item 8).
- **Inline renders before the model's reply.** The model's follow-up text should not repeat the card.
- **Visual rules:**
  - Use system fonts, with no custom fonts.
  - Don't add your logo (ChatGPT appends it).
  - Don't override background and text colors. Brand colors go on primary buttons and badges only.
  - WCAG AA contrast and alt text on every image.
  - Support dark mode through `hostContext.styles.variables` or the `@openai/apps-sdk-ui` library (npm 0.2.2, optional).
- **Plugin guidelines that touch homefit** (https://developers.openai.com/plugins/plugin-guidelines.md):
  - 3.5(b) rejects "pass-through intermediary" connectors.
  - 3.5(a) needs authorized API access.
  - 6.4 says use coarse location and don't ask for precise addresses in input schemas.
  - 1.3 bans comparing against competitors in the description.
  - 5.4 bans ads.
  - 5.1 bans selling digital products or subscriptions.
- **Decoupled pattern** (chatgpt-ui.md): a data tool (`search_homes`, no template) returns IDs and metadata. A separate render tool (`show_homes`) carries `resourceUri`. This lets the model filter or re-rank (the docs use a real-estate "school zone" example) before rendering, and avoids re-rendering the iframe on every call. For a quick take-home, one search tool carrying the `resourceUri` also works, with the trade-off above.

## 6. Minimal TypeScript example (compiled and smoke-tested; not yet run in live ChatGPT)

`package.json` (the versions npm actually installed: sdk 1.32.2, ext-apps 1.7.5, zod 3.25.76, esbuild 0.25.12, tsx 4.23, typescript 5.9.3):
```json
{ "type": "module",
  "dependencies": {
    "@modelcontextprotocol/sdk": "^1.32.2",
    "@modelcontextprotocol/ext-apps": "^1.7.5",
    "zod": "^3.25.76" },
  "devDependencies": { "@types/node": "^22", "esbuild": "^0.25.0", "tsx": "^4.19.2", "typescript": "^5.9.2" },
  "scripts": { "build:widget": "esbuild widget.ts --bundle --format=esm --minify --outfile=dist/widget.js",
               "start": "npm run build:widget && tsx server.ts" } }
```

`tsconfig.json` (used for the `npx tsc -p .` check, which reported zero errors):
```json
{ "compilerOptions": { "target": "ES2022", "module": "NodeNext", "moduleResolution": "NodeNext", "strict": true,
    "noEmit": true, "skipLibCheck": true, "lib": ["ES2022", "DOM"], "types": ["node"] },
  "include": ["server.ts", "widget.ts"] }
```
Bundle size: the widget comes to 565 KB unminified and 301 KB with `--minify`, because `ext-apps` pulls in zod and the SDK protocol code. A hand-rolled `postMessage` bridge (as in OpenAI's quickstart HTML) is much smaller if that matters.

`server.ts`:
```ts
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { registerAppResource, registerAppTool, RESOURCE_MIME_TYPE }
  from "@modelcontextprotocol/ext-apps/server";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";

const URI = "ui://homefit/carousel-v1.html";
const js = readFileSync("dist/widget.js", "utf8").replace(/<\/script/gi, "<\\/script");
const html = `<!doctype html><html><meta charset="utf-8"><body><div id="root"></div><script type="module">${js}</script></body></html>`;

const HOMES = [ // replace with real search; use data: or allowlisted image URLs
  { id: "h1", address: "123 Oak St, Austin, TX", price: 520000, beds: 3, baths: 2, why: "Under budget, 12 min to work" },
  { id: "h2", address: "88 Pine Ave, Austin, TX", price: 495000, beds: 3, baths: 2, why: "Fenced yard, outside flood zone" },
];
const home = z.object({ id: z.string(), address: z.string(), price: z.number(),
  beds: z.number(), baths: z.number(), why: z.string() });

function build() {
  const server = new McpServer({ name: "homefit", version: "0.1.0" },
    { instructions: "Call search_homes first, then show_homes with the IDs you want displayed." });

  registerAppResource(server, "homefit-carousel", URI, {}, async () => ({
    contents: [{ uri: URI, mimeType: RESOURCE_MIME_TYPE, text: html, _meta: { ui: {
      prefersBorder: true,
      domain: "https://YOUR-APP-DOMAIN",              // required for submission
      csp: { connectDomains: [], resourceDomains: ["https://YOUR-IMAGE-CDN"] } },
      "openai/widgetDescription": "Carousel of matching US homes.",
      "openai/ui": { availableDisplayModes: ["inline", "fullscreen"], preferredDisplayMode: "inline" } } }],
  }));

  // data tool: no widget
  server.registerTool("search_homes", {
    title: "Search homes",
    description: "Use this when the user wants US homes matching criteria (budget, beds, location). Returns candidates; then call show_homes to display them.",
    inputSchema: { city: z.string(), max_price: z.number().optional(), min_beds: z.number().optional() },
    outputSchema: { homes: z.array(home) },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    _meta: { "openai/toolInvocation/invoking": "Searching homes…", "openai/toolInvocation/invoked": "Found homes" },
  }, async ({ max_price, min_beds }) => {
    const homes = HOMES.filter(h => (!max_price || h.price <= max_price) && (!min_beds || h.beds >= min_beds));
    return { structuredContent: { homes }, content: [{ type: "text", text: `Found ${homes.length} homes.` }] };
  });

  // render tool: owns the template
  registerAppTool(server, "show_homes", {
    title: "Show homes",
    description: "Display homes as a carousel. Call search_homes first and pass the IDs to show (3-8).",
    inputSchema: { ids: z.array(z.string()).min(1).max(8) },
    outputSchema: { homes: z.array(home) },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    _meta: { ui: { resourceUri: URI } },
  }, async ({ ids }) => {
    const homes = HOMES.filter(h => ids.includes(h.id));
    return { structuredContent: { homes }, content: [{ type: "text", text: `Showing ${homes.length} homes.` }],
             _meta: { photosById: {} /* widget-only bulk data */ } };
  });

  // widget-only follow-up tool
  server.registerTool("get_home_details", {
    title: "Get home details", description: "Widget-only: cost breakdown for one home.",
    inputSchema: { id: z.string() },
    outputSchema: { id: z.string(), monthlyCost: z.number(), note: z.string() },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    _meta: { ui: { visibility: ["app"] } },
  }, async ({ id }) => {
    const h = HOMES.find(x => x.id === id)!;
    const out = { id, monthlyCost: Math.round(h.price * 0.0065 + 450), note: "Est. mortgage + tax + insurance" };
    return { structuredContent: out, content: [{ type: "text", text: out.note }] };
  });
  return server;
}

createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://${req.headers.host}`);
  if (url.pathname !== "/mcp") { res.writeHead(404).end(); return; }
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Expose-Headers", "Mcp-Session-Id");
  if (req.method === "OPTIONS") { res.writeHead(204, { "Access-Control-Allow-Methods": "POST, GET, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "content-type, mcp-session-id, mcp-protocol-version" }).end(); return; }
  const server = build();
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  res.on("close", () => { transport.close(); server.close(); });
  await server.connect(transport);
  await transport.handleRequest(req, res);
}).listen(Number(process.env.PORT ?? 8787), () => console.log("http://localhost:8787/mcp"));
```
(Stateless transport per request follows https://developers.openai.com/plugins/build/app-quickstart.md.)

What the smoke test showed (raw `curl` JSON-RPC with `accept: application/json, text/event-stream`, plus `npx @modelcontextprotocol/inspector@latest --cli http://localhost:8787/mcp --transport http --method tools/call --tool-name search_homes --tool-arg city=Austin`):
- `initialize` returns the `instructions` string, with `tools` and `resources` capabilities.
- `tools/list` returns 3 tools with explicit annotations and `outputSchema`.
- `show_homes` carries `_meta.ui.resourceUri`. `registerAppTool` from ext-apps 1.7.5 also adds the deprecated flat key `"ui/resourceUri"` automatically. That is harmless, but don't be surprised to see it.
- `get_home_details` carries `_meta.ui.visibility: ["app"]`. The server still lists it, and the host is responsible for hiding it from the model (per the spec).
- `resources/list` returns `ui://homefit/carousel-v1.html` with `text/html;profile=mcp-app`.
- `resources/read` returns the inlined HTML with the `ui`, `openai/widgetDescription` and `openai/ui` `_meta` intact.
- `tools/call` worked for all three tools:
  - `search_homes` with `max_price` 510000 returned 1 home.
  - `show_homes` returned `structuredContent` and the widget-only `_meta`.
  - `get_home_details` returned the cost line.

`widget.ts` (plain TS, bundled into the HTML):
```ts
import { App } from "@modelcontextprotocol/ext-apps";

type Home = { id: string; address: string; price: number; beds: number; baths: number; why: string };
const root = document.getElementById("root")!;
const app = new App({ name: "homefit-carousel", version: "0.1.0" });
const oa = (window as any).openai;                       // ChatGPT-only extension
let favs: string[] = oa?.widgetState?.favs ?? [];
let homes: Home[] = [];
const detail: Record<string, string> = {};

function toggleFav(id: string) {
  favs = favs.includes(id) ? favs.filter(f => f !== id) : [...favs, id];
  oa?.setWidgetState?.({ favs });                        // synchronous, per-widget-instance
  render();
}
async function showDetail(id: string) {
  const r = await app.callServerTool({ name: "get_home_details", arguments: { id } });
  const s = r.structuredContent as any;
  detail[id] = `~$${s.monthlyCost}/mo. ${s.note}`;
  render();
}
function render() {
  root.replaceChildren();
  const row = document.createElement("div");
  row.style.cssText = "display:flex;gap:12px;overflow-x:auto;padding:8px;font-family:system-ui";
  for (const h of homes) {
    const c = document.createElement("div");
    c.style.cssText = "min-width:220px;border:1px solid #8884;border-radius:12px;padding:12px";
    c.innerHTML = `<b></b><div></div><div></div><small></small>`;
    (c.children[0] as HTMLElement).textContent = `$${h.price.toLocaleString()}`;
    (c.children[1] as HTMLElement).textContent = `${h.beds} bd · ${h.baths} ba · ${h.address}`;
    (c.children[2] as HTMLElement).textContent = h.why;
    (c.children[3] as HTMLElement).textContent = detail[h.id] ?? "";
    const fav = document.createElement("button");
    fav.textContent = favs.includes(h.id) ? "★ Saved" : "☆ Save";
    fav.onclick = () => toggleFav(h.id);
    const det = document.createElement("button");
    det.textContent = "Monthly cost";
    det.onclick = () => showDetail(h.id);
    c.append(fav, det);
    row.append(c);
  }
  root.append(row);
}
app.ontoolresult = (r) => { homes = ((r.structuredContent as any)?.homes ?? []) as Home[]; render(); };
await app.connect();
```
Not covered in the sketch: dark-mode styling from `hostContext.styles.variables`, images, an "Ask about this" button via `app.sendMessage({role:"user", content:{type:"text", text:"..."}})`, and fullscreen via `app.requestDisplayMode({mode:"fullscreen"})`.

### Test locally
1. `npm i && npm start` serves `http://localhost:8787/mcp`.
2. `npx @modelcontextprotocol/inspector@latest`, choose Streamable HTTP, connect, and call each tool. Check `outputSchema` validation (https://developers.openai.com/plugins/deploy/connect-chatgpt.md).
3. `ngrok http 8787`. Use `https://<sub>.ngrok.app/mcp` (include `/mcp`).
4. In ChatGPT: https://chatgpt.com/plugins > plus > Add custom MCP server > paste URL > No authentication > accept the risk warning > Create as a plugin. Install it, start a new chat and type `@homefit`.
5. After any tool, metadata or resource change, open the connection in ChatGPT Plugins and click **Refresh**, then start a NEW conversation.
6. Optional: the API Playground (Tools > Add > MCP Server) shows raw request and response logs.
7. Keep a golden prompt set of direct, indirect and negative prompts (https://developers.openai.com/plugins/guides/optimize-metadata.md).
8. Account and workspace policy can restrict custom MCP servers (connect-chatgpt.md).

## 7. Gotchas
- Pin `ext-apps@^1.7.5`. The default `latest` is 2.x and needs sdk 2.x split packages and zod 4.
- Use `text/html;profile=mcp-app` and `_meta.ui.resourceUri`. Copying the examples repo's Pizzaz server brings in the legacy `skybridge` and `openai/outputTemplate`.
- Both inline and fullscreen in `availableDisplayModes` means fullscreen by default. Set `preferredDisplayMode:"inline"`.
- Inline the JS into the HTML (or allowlist script origins in `resourceDomains`). Escape `</script` in the bundle.
- With no `outputSchema` and a mismatch, results can fail validation. Declare `outputSchema` and keep it exact.
- The widget's `toolInput` can be null for approval-gated tools. Don't depend on it. Render from the tool result.
- Don't use `localStorage` for core state. Browser storage is wiped on the Dec 15 origin change. Don't use `alert`, `confirm`, or `navigator.clipboard` (blocked).
- No nested scrolling in inline cards. Avoid hover-only actions on mobile. Avoid fixed heights (troubleshooting.md).
- Keep tools responsive. The docs say components feel sluggish past a few hundred milliseconds.
- Don't include your logo or a competitor comparison in the UI or description.
- Names for public submission: no "MCP", "Plugin" or comparative words like "best" in tool names.
- Submission needs a public stable HTTPS `/mcp`, domain verification, and `_meta.ui.domain` for UI plugins. A temporary ngrok URL is not enough (https://developers.openai.com/plugins/build/mcp-server.md).
- Your search tool's data source must be authorized. Scraped or pass-through listings risk rejection (guidelines 3.5).

## Tested vs not tested
- Tested (Dec 9, 2026, on the box):
  - `npm i` with the pins.
  - `tsc --strict` with zero errors.
  - The server starts on `:8787/mcp`.
  - `initialize`, `tools/list`, `resources/list` and `resources/read` work.
  - `tools/call` works for all 3 tools, over curl and the MCP Inspector CLI.
  - The widget bundles with esbuild.
- Not tested:
  - Live ChatGPT rendering (needs ngrok and a signed-in ChatGPT account).
  - The widget's runtime behavior in a host: `ui/initialize`, `ontoolresult` rendering, `callServerTool` from the iframe, and `setWidgetState` persistence.
  - Whether ChatGPT honors `preferredDisplayMode` and hides the `["app"]` tool.
  - CSP behavior for images and map tiles.
  - Whether ChatGPT still accepts the legacy skybridge mime type.
- Not read: the full MCP Apps docs overview page (https://modelcontextprotocol.io/docs/extensions/apps). I relied on the stable spec file instead.
