# Changelog

## Unreleased

- pass 2: widget moved to MCP Apps. This follows the widget correction in `docs/DESIGN.md` (Dec 10).
  - **Resource.** The widget is now an MCP Apps resource, `ui://homefit/app.html`, with MIME `text/html;profile=mcp-app`. `search_homes`, `get_home` and `compare_homes` point at it with `_meta.ui.resourceUri`, registered through ext-apps `registerAppTool` and `registerAppResource`. `text/html+skybridge` and `openai/outputTemplate` are gone. The `openai/toolInvocation` status strings stay.
  - **Packages.** `@modelcontextprotocol/ext-apps@^1.7.5`, `@modelcontextprotocol/sdk@^1.32` (1.32.2) and zod 3 (3.25.76). I moved off zod 4 because ext-apps 2.x would need the split SDK packages and zod 4.
  - **Widget bridge.** The widget is TypeScript (`src/widget/main.ts`) on the ext-apps `App` client. It reads results from `ui/notifications/tool-result` and acts through `tools/call`, `ui/message`, `ui/request-display-mode` and `ui/update-model-context`. `window.openai` is only a fallback, used when no MCP Apps host connects within 3 seconds. esbuild bundles it into the single HTML file (`npm run widget:build`), which is 316 KiB, mostly the `App` client with the SDK and zod.
  - **Resource metadata.** `_meta.ui` carries `csp` with no external domains (the map stays a tile-free SVG), `prefersBorder: true` and `preferredDisplayMode: "inline"`. The last key is not in the ext-apps 1.7.5 spec types, and I couldn't reach OpenAI's docs from this box to confirm where ChatGPT reads it, so it is unverified.
  - **Harness.** The harness is now a real MCP Apps host. It loads the widget in a sandboxed iframe and drives it with the official ext-apps `AppBridge` over postMessage: it answers `ui/initialize`, delivers the tool input and result, sizes the frame from `size-changed`, and forwards `tools/call` to the real server. `/legacy` keeps the `window.openai` mock to test the fallback.
  - **Tests.** `npm test` passes: 134 tests in 9 files (unit 110, integration 13, widget 11), and typecheck is clean.
    - The integration test now checks the MIME type, `_meta.ui.resourceUri`, no `openai/outputTemplate`, and the resource's `_meta.ui`.
    - The integration test also checks that the page loads nothing from another origin (`src`/`href`/`url()`/`@import`). The bundle does contain URL strings from library code, such as JSON Schema ids.
    - The widget tests cover the handshake, opening inline, `get_home` via `tools/call`, `update-model-context` on open and back, compare via `ui/message`, the fullscreen map, frame sizing and the legacy fallback.
    - The MCP Inspector CLI shows the new MIME type and `_meta.ui.resourceUri`.
  - **Fix.** In fullscreen inside a full-height host frame, the action bar fell off the screen. The layout is now a full-height column, and a test checks that the bar stays on screen.
  - **Still not done.** Not deployed to Vercel and not run in ChatGPT or Claude. Two Downtown Austin pins still overlap on the map.
- pass 1: v1 build. Builds the v1 of `docs/DESIGN.md`.
  - **Server.** A TypeScript MCP server (`@modelcontextprotocol/sdk` 1.32.2, zod 4) with the four read-only tools: `search_homes`, `get_home`, `compare_homes`, `estimate_monthly_cost`. It runs stateless Streamable HTTP at `/mcp`, from `npm run dev` locally and from `api/mcp.ts` as a Vercel Function. Every tool declares input and output schemas and returns text for hosts without widgets.
  - **Receipt.** Each search criterion gets one receipt line with a status: applied, approximated, unverified, declined or unsupported. Tags absent from a listing keep the home in, marked "not stated". Listings not seen in 14 days are hidden and counted. When fewer than 3 homes match, the search names the one filter whose drop adds the most homes. Person-based asks ("safe", "families like ours", religion, race) are declined with the fixed copy from the design, and the rest of the search still runs.
  - **Data.** 120 synthetic listings in Austin and the SF Peninsula, rentals and sales, in `data/demo-listings.json`. A seeded generator (`npm run data:generate`) builds them, and they sit behind a `ListingSource` interface. Every listing, card and tool text is labelled demo data.
  - **Widget.** One widget (`ui://homefit/app.html`, `text/html+skybridge`) with results, detail and compare views and a fullscreen SVG pin map. It reads `window.openai.toolOutput`, opens details through `callTool`, and sends Compare, Show cheaper and Drop-filter as follow-up messages. `openai/outputTemplate` is set on `search_homes`, `get_home` and `compare_homes`.
  - **Tests.** `npm test` passes: 131 tests in 9 files, and typecheck is clean. The unit tests include the 28-query bank with exact counts on the demo data. The integration test starts the server and calls every tool with the SDK's real client. The Playwright test renders the widget in a local harness with a mocked `window.openai`. I also ran the MCP Inspector CLI against the local server (`tools/list`, `tools/call get_home`) and both worked.
  - **Departures from the design.**
    - The widget uses Apps SDK skybridge and `window.openai`, as asked for this pass, not the MCP Apps `ui/*` bridge. Claude and other MCP Apps hosts won't render it yet.
    - Tags are `Checked<boolean>`, not `Checked<true>`, so a listing can confirm "no garage" and a hard filter can exclude it.
    - The FEMA enrichment script was not built. Flood zones come from a demo table and say so.
    - The widget is hand-written HTML inlined by a script, not a Vite build.
  - **Not done.** It is not deployed to Vercel and not run in ChatGPT. On the fullscreen map, two pins in Downtown Austin overlap.
