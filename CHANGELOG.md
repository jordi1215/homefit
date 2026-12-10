# Changelog

## Unreleased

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
