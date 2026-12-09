# How ChatGPT plugins work (Apps SDK / MCP Apps)

Researched Dec 9, 2026. developers.openai.com, help.openai.com and community.openai.com were blocked from this session (DNS). OpenAI-doc claims therefore come from three places: OpenAI's own GitHub repos (the `openai/plugins` agent skills, which copy the docs' rules), search snippets of the docs, and the MCP Apps spec. Each claim says which. See Limits.

**Bottom line:**
- Build on the **MCP Apps standard**: a `ui://` resource with MIME `text/html;profile=mcp-app`, `_meta.ui.resourceUri` on the tool, and the `ui/*` postMessage bridge. Add `window.openai` only as an optional layer (`setWidgetState`, `requestModal`). The same server then renders in ChatGPT, Claude, MCPJam and VS Code, which is the fallback if Ali can't load it in ChatGPT.
- **Split the tools.** `search_homes` (data) returns compact `structuredContent` plus a text summary. `show_homes` (render) takes **listing IDs only**, so the widget can only ever show real listings. OpenAI's own skill uses this exact pattern, with `propertyIds` for a property map.
- **Getting Ali in is the biggest risk.** Adding a custom MCP server to ChatGPT is **web-only**. The official help text lists it for **Business and Enterprise/Edu**. Pro and Plus access is reported inconsistently. Ship a public no-auth HTTPS `/mcp` URL, a 5-step setup card, a Claude custom-connector path (works on Claude Free), and a Loom.
- **Use the new widget origin from day one** (changelog, Nov 30, 2026: origins derived from the exact MCP server URL; migrate by **Dec 15**). Freeze the final server URL before you allowlist any map or image domain.
- **Don't submit to the directory for this deadline.** Review takes about 1–5 weeks per round, and OpenAI publishes no SLA.

## Questions this answers
1. What are the moving parts (server, tools, UI resource, bridge), and what does the model see versus the widget?
2. Display modes, state, widget→chat actions, links, CSP for listing photos and maps, size limits.
3. Tool design rules: the data/render split, annotations, descriptions.
4. Auth options.
5. How Ali can actually try an unpublished app today, and which fallbacks exist.
6. Recent changes (the Dec 15 origin change), hosting and transport, starter examples, known pain points.

## Findings

### 1. Architecture

| Piece | What it is | Source |
|---|---|---|
| MCP server | Exposes tools and resources over HTTP at `/mcp` | [sourced] [OpenAI build skill](https://github.com/openai/plugins/blob/main/plugins/openai-developers/skills/build-chatgpt-app/SKILL.md) |
| UI resource | URI "MUST start with `ui://`". MIME `text/html;profile=mcp-app`. Served via `resources/read` | [sourced] [MCP Apps spec 2026-01-26](https://github.com/modelcontextprotocol/ext-apps/blob/main/specification/2026-01-26/apps.mdx) |
| Tool → UI link | `_meta.ui.resourceUri` on the tool. The flat `_meta["ui/resourceUri"]` key is deprecated. `openai/outputTemplate` is ChatGPT's alias | [sourced] spec; [migration doc](https://github.com/modelcontextprotocol/ext-apps/blob/main/docs/migrate_from_openai_apps.md) |
| Tool visibility | `_meta.ui.visibility: ["model","app"]` (default: both). `["app"]` hides a tool from the model. The widget can still call it | [sourced] spec |
| Bridge | JSON-RPC over postMessage. View→host: `ui/initialize`, `tools/call`, `ui/message`, `ui/open-link`, `ui/request-display-mode`, `ui/update-model-context`. Host→view: `ui/notifications/tool-input`, `tool-input-partial`, `tool-result`, `tool-cancelled`, `host-context-changed`, `ui/resource-teardown` | [sourced] spec |
| Status spec | MCP Apps spec stable as of 2026-01-26. Hosts listed: ChatGPT, Claude, VS Code, Goose, Postman, MCPJam, mcp-use Inspector | [sourced] [ext-apps README](https://github.com/modelcontextprotocol/ext-apps) |

**What each party sees:**
- `structuredContent` reaches both the model and the widget. Keep it concise. [sourced] [OpenAI build skill](https://github.com/openai/plugins/blob/main/plugins/openai-developers/skills/build-chatgpt-app/SKILL.md)
- `content` is the narration text. Text-only hosts read it. [sourced] same; [Claude MCP Apps quickstart](https://claude.com/docs/connectors/building/mcp-apps/quickstart)
- `_meta` goes to the widget only. Use it for "large maps, caches, or sensitive widget-only hydration data". [sourced] [OpenAI interactive-state reference](https://github.com/openai/plugins/blob/main/plugins/openai-developers/skills/build-chatgpt-app/references/interactive-state-sync-patterns.md)
- The Apps SDK reference says to declare `outputSchema` for any tool that returns `structuredContent`. [sourced] (search snippet of [OpenAI reference](https://developers.openai.com/apps-sdk/reference/))
- OpenAI's submission checker treats a missing `outputSchema` as a warning, not a blocker. [sourced] [submission skill](https://github.com/openai/plugins/blob/main/plugins/openai-developers/skills/chatgpt-app-submission/SKILL.md)
- Gotcha: when a tool returns `structuredContent`, Claude's model receives that JSON as the tool result instead of your `content` text. [sourced] [Claude quickstart](https://claude.com/docs/connectors/building/mcp-apps/quickstart)
  - So `structuredContent` must read well to a model on its own: short fields, include `why_match`. [inference]

**`window.openai` vs. the standard.** [sourced] [migration doc](https://github.com/modelcontextprotocol/ext-apps/blob/main/docs/migrate_from_openai_apps.md)

| ChatGPT `window.openai` | MCP Apps equivalent |
|---|---|
| `toolOutput` / `toolResponseMetadata` | `ontoolresult` → `structuredContent` / `_meta` |
| `callTool` | `tools/call` (`app.callServerTool`) |
| `sendFollowUpMessage({prompt})` | `ui/message` (`app.sendMessage`) |
| `openExternal({href})` | `ui/open-link` (`app.openLink`) |
| `requestDisplayMode` | `ui/request-display-mode` |
| `widgetState` / `setWidgetState` | **None.** Use server state or localStorage |
| `requestModal`, `uploadFile`, `setOpenInAppUrl`, `requestClose`, `openai/toolInvocation/*` status strings, `openai/widgetDescription` | **None** (ChatGPT-only) |

- OpenAI's own guidance: build the baseline on the bridge and treat `window.openai` as additive. [sourced] [window-openai-patterns](https://github.com/openai/plugins/blob/main/plugins/openai-developers/skills/build-chatgpt-app/references/window-openai-patterns.md)
- Always set `openai/widgetDescription` so the model knows what the widget shows. Version the template URI when the bundle changes, because the URI acts as a cache key. [sourced] [docs-workflow reference](https://github.com/openai/plugins/blob/main/plugins/openai-developers/skills/build-chatgpt-app/references/apps-sdk-docs-workflow.md)

### 2. Display, state, actions, CSP, maps

- **Display modes:** the spec defines `inline` (default), `fullscreen` and `pip`. [sourced] spec
  - ChatGPT's carousel is an inline *layout*, not a separate mode. [inference], consistent with the UI guidelines in ANALYSIS.md
  - Check `availableDisplayModes` before you request a mode. [sourced] migration doc
- **State:**
  - `setWidgetState` persists a widget-local snapshot. [sourced] window-openai-patterns
  - It has no MCP Apps equivalent. [sourced] migration doc
  - The changelog's 2025-11-04 entry published "guidance for preserving state". [sourced] (search snippet, [changelog](https://developers.openai.com/apps-sdk/changelog/))
  - **Decision:** keep the source of truth on the server, keyed by a `search_id` returned in `structuredContent`. Use widgetState only for UI sugar such as the selected card. [inference]
- **Widget → chat:**
  - `ui/message` / `sendFollowUpMessage` posts a user-visible message. Use it for "Compare #2 and #4" buttons.
  - `tools/call` refreshes the widget in place without a new turn. Use it for "next page" and filter chips.
  - `ui/update-model-context` changes what the model sees on later turns without posting anything. Use it for "user shortlisted 3 homes".
  - [sourced] spec; [inference] for the mapping
- **External links:** `openExternal({href})` "through ChatGPT's vetted flow". [sourced] window-openai-patterns
  - Keep the legacy domain fields for "Open in app" and link handling. [sourced] (search snippet, [widget-origin migration guide](https://developers.openai.com/plugins/guides/widget-origin-migration))
- **Default CSP** when the resource declares none:
  - `img-src 'self' data:` and `connect-src 'none'`, so **third-party listing photos are blocked by default**. [sourced] spec
  - Declare `_meta.ui.csp.resourceDomains` for photo CDNs and tiles, and `connectDomains` for fetch/XHR. [sourced] spec; [community thread](https://community.openai.com/t/widget-csp-domain-warning/1371258/4) (search snippet)
  - Put the CSP on the resource contents, not the tool. [sourced] same thread (search snippet)
  - `openai/widgetCSP` (snake_case) is the legacy form. `ui.csp` wins field by field. [sourced] [MCPJam guide](https://docs.mcpjam.com/guides/first-chatgpt-app-react) (search snippet)
  - Reviewers check the declared CSP against what the UI actually loads and want it narrow. Wildcards get flagged. [sourced] [submission skill](https://github.com/openai/plugins/blob/main/plugins/openai-developers/skills/chatgpt-app-submission/SKILL.md); [mapbox/mcp-server #265](https://github.com/mapbox/mcp-server/issues/265) (search snippet)
  - **Can a widget show RentCast or MLS photo URLs?** Yes, if each photo host is listed in `resourceDomains`. Many listing feeds use rotating or signed CDN hosts, so proxying photos through your own domain (one entry, stable) is safer. [inference]
- **Maps:**
  - OpenAI's Pizzaz map uses **Mapbox GL**. [sourced] [pizzaz index.jsx](https://github.com/openai/openai-apps-sdk-examples/blob/main/src/pizzaz/index.jsx)
  - The official MCP Apps map example uses CesiumJS + OpenStreetMap, with both `connectDomains` and `resourceDomains` set for `*.openstreetmap.org`. [sourced] [map-server](https://github.com/modelcontextprotocol/ext-apps/tree/main/examples/map-server)
  - Mapbox GL fetches styles and tiles from `api.mapbox.com` via fetch, so it goes in connect rules (plus `events.mapbox.com` for telemetry). [sourced] mapbox issue #265 (search snippet)
  - Raster Leaflet tiles are image loads, so they go in `resourceDomains`. [sourced] (search snippet, [DEV post](https://dev.to/cptrodgers/mcp-app-csp-explained-why-your-widget-wont-render-9n1))
  - **Recommendation:** use Leaflet or MapLibre with one raster tile host (e.g. Carto or MapTiler), bundled. That means no token and two CSP entries. [inference]
  - Don't use OSM's own tile server for a public demo; its usage policy discourages it. [inference, unverified]
- **Payload size limits:** I found no published limit. [Limits]
  - The skill only says to keep `structuredContent` "small enough for follow-up reasoning" and move large blobs to `_meta`. [sourced] interactive-state reference
  - **Decision:** 8–10 listings per call, about 15 fields each in `structuredContent`; photo arrays and full descriptions in `_meta`. [inference]

### 3. Tool design guidance

- One job per tool. Descriptions start "Use this when…". Inputs use enums and bounds. Decide for each tool whether it is data, render or both. [sourced] [build skill](https://github.com/openai/plugins/blob/main/plugins/openai-developers/skills/build-chatgpt-app/SKILL.md)
- The data/render split exists so "the model can fetch the data and look at it before choosing to render the widget UI or not". The render tool's description states its prerequisite ("Call `search` first"). [sourced] [docs-workflow](https://github.com/openai/plugins/blob/main/plugins/openai-developers/skills/build-chatgpt-app/references/apps-sdk-docs-workflow.md)
- **Render input = IDs** to guarantee 1st-party data, e.g. "`propertyIds` for a render property map widget that takes IDs returned from the fetch properties nearby tool". [sourced] same. This is the homefit pattern verbatim.
- Attach the template only to the render tool. Attaching a widget to every tool is a listed anti-pattern. [sourced] interactive-state reference
- Handlers must be idempotent because the model retries. [sourced] docs-workflow
- **Annotations:**
  - `readOnlyHint`, `destructiveHint` and `openWorldHint` must each be explicitly set. "Missing or null hints are submission blockers." [sourced] [submission skill](https://github.com/openai/plugins/blob/main/plugins/openai-developers/skills/chatgpt-app-submission/SKILL.md)
  - Each hint needs a one-sentence justification. [sourced] same
  - All homefit tools are read-only: `readOnlyHint:true`, `destructiveHint:false`, `openWorldHint:false`. They read third-party APIs but change no outside state. [inference] from the skill's definition ("can change public internet state or third-party systems")
- **Tools must work without UI:** `content` stays for hosts that don't render UI. [sourced] [Claude quickstart](https://claude.com/docs/connectors/building/mcp-apps/quickstart)
- For connector-like or data-only apps, prefer the standard `search`/`fetch` tool shapes. [sourced] build skill
  - homefit is not connector-like, so use domain tools. [inference]
- The submission checker also flags vague or overbroad tool names and any input field that asks for SSNs, credentials or other sensitive data. [sourced] submission skill

### 4. Auth

- **ChatGPT:**
  - No-auth, OAuth and mixed (per-tool) are all supported. The Pizzaz "Authenticated" example demos "different levels of OAuth". [sourced] [examples README](https://github.com/openai/openai-apps-sdk-examples)
  - HiringCafe's own app is public plus optional OAuth (ANALYSIS.md).
- If the app requires auth, submission needs review-safe demo credentials. [sourced] build skill §9
- **Claude:** "No sign-in", OAuth, "Sign in when needed" (mixed) and API-key headers are all supported. [sourced] [Claude add-unlisted](https://claude.com/docs/connectors/custom/add-unlisted)
- **Decision:** no auth. Saved searches are out of scope. [inference]

### 5. How Ali can try an unpublished app (most important)

| Path | Who / where | Status |
|---|---|---|
| ChatGPT custom MCP server | Help center: "custom MCP server connections and full MCP support are available for ChatGPT **Business and Enterprise/Edu** customers on ChatGPT **web**". Plus button → **Add custom MCP server**, "You don't need to turn on Developer Mode first" | [sourced] (search snippet, [help center 12584461](https://help.openai.com/en/articles/12584461-developer-mode-and-mcp-apps-in-chatgpt)) |
| ChatGPT Developer Mode (legacy route) | Settings → Apps & Connectors → Advanced → Developer Mode, then create an app with the public `/mcp` URL. Refresh the app after changing tool metadata | [sourced] [build skill §7](https://github.com/openai/plugins/blob/main/plugins/openai-developers/skills/build-chatgpt-app/SKILL.md) |
| Pro / Plus | Secondary sources disagree: "Pro… read/fetch permissions in developer mode", "Developer Mode… Plus, Pro, Business…", "help center does not list Plus or Free (Oct 2026)" | [sourced] (search snippets: [coworker.ai](https://coworker.ai/blog/chatgpt-mcp), [eseospace](https://eseospace.com/blog/chatgpt-developer-mode-mcp/), [tokenrip](https://tokenrip.com/blog/add-mcp-to-chatgpt)) |
| Free | No custom servers | [sourced] (search snippet, same blogs) |
| Business workspace | Only admins/owners enable developer mode and deploy apps | [sourced] (search snippet, help center) |
| Mobile | Custom MCP apps can't be added on mobile. Directory apps do work on iOS/Android | [sourced] (search snippets: [fastero](https://fastero.com/blog/chatgpt-mcp), [community thread](https://community.openai.com/t/apps-sdk-on-mobile-devices/1366422)) |
| EEA / CH / UK | Apps launched excluding these regions | [sourced] (search snippet, [OpenAI launch post](https://openai.com/index/introducing-apps-in-chatgpt/)) |
| Directory submission | Needs a verified org and the Owner role. Submit in the Platform dashboard with test prompts, privacy policy and screenshots. Exactly 5 positive and 3 negative test cases in the submission JSON | [sourced] build skill §9; submission skill |
| Review time | No official SLA: "please do not contact support to request expedited review". Crowd data: median about 8 days to approval; reports run from 15 days to 90 days | [sourced] (search snippets: [chatgptappsrank](https://chatgptappsrank.com/guides/submit-app-to-chatgpt-directory), [community](https://community.openai.com/t/app-review-process-timelines-for-chatgpt-app-store/1378947)) |

- [inference] Ali ships a ChatGPT app, so he almost certainly has a workspace or plan that can add a custom server. That still isn't guaranteed, so:
  1. Put one stable public URL in the README.
  2. Add the 5-step setup for both the "Add custom MCP server" and Developer Mode routes.
  3. Say "use chatgpt.com on desktop, not the phone app".
  4. Note that after any server change you must refresh the app in Settings.
  5. Add a Claude fallback.
  6. Include a Loom.
- **Fallback hosts that render the same app:**
  - **Claude:** add a custom connector by URL on **Free, Pro, Max, Team and Enterprise** (Free = one connector). Supports no sign-in. Inline + side panel + fullscreen. [sourced] [Claude add-unlisted](https://claude.com/docs/connectors/custom/add-unlisted); [Claude getting started](https://claude.com/docs/connectors/building/mcp-apps/getting-started)
    - Claude needs `_meta.ui.domain` = first 32 hex chars of SHA-256(server URL) + `.claudemcpcontent.com`, only if the UI runs its own OAuth or needs a stable origin. [sourced] same
  - **MCPJam, mcp-use Inspector, VS Code, Goose, ext-apps `basic-host`:** run locally with no account. [sourced] [ext-apps README](https://github.com/modelcontextprotocol/ext-apps)
  - MCPJam has a CSP-violation debug panel. [sourced] (search snippet, [MCPJam docs](https://docs.mcpjam.com/contributing/openai-sdk-architecture))

### 6. Recent changes (last ~3 months)

- **2026-11-30 changelog:** ChatGPT moves remote MCP apps to widget origins "derived from the exact configured MCP server URL". Before **Dec 15**, add the generated origin to API allowlists, embed policies and third-party settings. [sourced] (search snippet, [changelog](https://developers.openai.com/apps-sdk/changelog/); [migration guide](https://developers.openai.com/plugins/guides/widget-origin-migration))
  - Allowlist entry = full `https://` origin, with no path, query or trailing slash. [sourced] (search snippet, same)
  - The host wrapper exposes the origin as `data-mcp-app-origin-generated`. [sourced] (search snippet, [plugin reference](https://developers.openai.com/plugins/reference))
  - Browser storage under the old origin is **not** carried over. [sourced] (search snippet, [security guide](https://developers.openai.com/plugins/guides/security-privacy))
  - Impact for homefit:
    - Any URL-restricted key (Mapbox, MapTiler, Google) must allow the generated origin.
    - Changing the server URL (say, `/mcp` → `/mcp/`) changes the origin.
    - Don't rely on localStorage.
    - [inference]
- **2026-10-15 (Business release notes):** admins can manage up to 25 plugins at a time. [sourced] (search snippet, [Business release notes](https://help.openai.com/en/articles/11391654-chatgpt-business-release-notes))
- The help center renamed connectors to apps (Dec 17, 2025), and apps are now called **plugins**. UI labels vary. Give Ali both names. [sourced] (search snippet, [help center](https://help.openai.com/en/articles/12584461-connectors-in-chatgpt)); build skill note on terminology
- I did not see the full changelog text for Sept–Nov 2026. [Limits]

### 7. Hosting, transport, starters

- **Transport:** Streamable HTTP "replaces the HTTP+SSE transport from protocol version 2024-11-05". [sourced] [MCP transports spec](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/main/docs/specification/2025-06-18/basic/transports.mdx)
  - Claude treats a URL ending `/sse` as the older transport. [sourced] Claude add-unlisted
  - **Use stateless Streamable HTTP on `/mcp`:** a fresh server per POST and 405 on GET, as in Claude's quickstart. [sourced] [Claude quickstart](https://claude.com/docs/connectors/building/mcp-apps/quickstart)
- **Stale official example:** the Pizzaz Node server still uses `SSEServerTransport` and the legacy MIME `text/html+skybridge`. [sourced] [pizzaz server.ts](https://github.com/openai/openai-apps-sdk-examples/blob/main/pizzaz_server_node/src/server.ts)
  - Copy its UI components (list, carousel, Mapbox map), not its server. [inference]
- **Hosting:**
  - Use a stable public HTTPS endpoint (not a tunnel) with low-latency streaming `/mcp`, logging and latency tracking. [sourced] build skill §8
  - **Cold starts:** a scale-to-zero host (Render free, Cloud Run with min=0) can stall the first tool call for several seconds while the reviewer watches. Pick an always-on instance (Fly.io with min 1 machine, Railway, or Vercel/Cloudflare with no heavy init). Warm the listing cache too. [inference]
- **Local dev:**
  - Tunnel with ngrok to `https://…/mcp`. [sourced] [examples README](https://github.com/openai/openai-apps-sdk-examples)
  - Python servers need `MCP_ALLOWED_HOSTS`/`MCP_ALLOWED_ORIGINS` set because of DNS-rebinding protection. [sourced] same
- **Starters, ranked:** [inference] based on the [build skill](https://github.com/openai/plugins/blob/main/plugins/openai-developers/skills/build-chatgpt-app/SKILL.md) order: official example → ext-apps example → fallback scaffold
  1. `@modelcontextprotocol/ext-apps` server helpers (`registerAppTool`, `registerAppResource`) plus a React or vanilla view. They write ChatGPT and Claude metadata together. [sourced] [Claude getting started](https://claude.com/docs/connectors/building/mcp-apps/getting-started)
  2. Pizzaz components for the carousel and map look.
  3. The ext-apps `map-server` for CSP wiring.
- No real-estate example exists in either repo. The closest are Pizzaz (list, carousel, map of places) and the docs' property-ID pattern. [sourced] examples README; docs-workflow
- OpenAI publishes Codex agent skills for this: `build-chatgpt-app` and `chatgpt-app-submission`. The submission skill emits `chatgpt-app-submission.json` for the submission form. [sourced] [openai/plugins](https://github.com/openai/plugins/tree/main/plugins/openai-developers/skills)

### 8. Known pain points

- After changing tools or metadata, you must refresh the app in ChatGPT settings. [sourced] build skill §7
- The Python Pizzaz server caches widget HTML, so restart it after a rebuild. [sourced] examples README
- Chrome 142 users may need to disable the `local-network-access` flag to see widgets during local dev. [sourced] examples README
- CSP warnings and blocked assets are the most common "widget won't render" cause. [sourced] (search snippets: [community thread](https://community.openai.com/t/widget-csp-domain-warning/1371258), [DEV post](https://dev.to/cptrodgers/mcp-app-csp-explained-why-your-widget-wont-render-9n1))
- Write-style tools have reportedly failed on iOS while working on desktop. [sourced] (search snippet, [community](https://community.openai.com/t/apps-sdk-on-mobile-devices/1366422))
- Long and unpredictable review queues. [sourced] see §5
- Register `ontoolinput`/`ontoolresult` handlers before `connect()`, or the first notification is lost. [sourced] [Claude quickstart](https://claude.com/docs/connectors/building/mcp-apps/quickstart)

## What this means for homefit

1. **Tools:**
   - `search_homes(criteria) → {search_id, applied_filters, relaxed?, listings[≤10] (id, price, beds, baths, sqft, address, lat/lng, dom, source, updated_at, why_match, watch_out)}` with an `outputSchema`.
   - `get_home(id)`.
   - `compare_homes(ids[])`.
   - `show_homes(ids[], view: "carousel"|"map")` as the render tool.
   - `estimate_monthly_cost(id, down, rate)`.
   - Every tool sets all three hints (`readOnlyHint:true`, `destructiveHint:false`, `openWorldHint:false`), plus `idempotentHint:true`.
2. **Bridge first:** use the `ext-apps` `App` class. Feature-detect `window.openai` only for `setWidgetState` (selected card) and `requestModal` if needed.
3. **Payload split:**
   - `structuredContent`: compact listing facts and why-match text.
   - `_meta`: photo URL arrays, full descriptions, polygon/geo data.
   - `content`: a 2–3 line text summary, so Claude, Claude Code and text hosts still work.
4. **CSP:**
   - Proxy photos through `https://<app-domain>/img/…`.
   - Use one raster tile host for Leaflet/MapLibre.
   - Declare exactly those in `_meta.ui.csp`. No wildcards.
   - Mirror them in `openai/widgetCSP` only if testing shows it's needed.
5. **Display:**
   - Inline carousel of 3–8 cards from `show_homes`.
   - A "Map" button calls `ui/request-display-mode` → fullscreen.
   - "Compare" and "Cheaper" buttons send `ui/message`.
   - Paging and filter chips use `tools/call` in place.
   - The shortlist goes through `ui/update-model-context`.
6. **Origin:**
   - Lock the production URL (e.g. `https://homefit.<domain>/mcp`) before Dec 10.
   - Read `data-mcp-app-origin-generated` once in dev and allowlist it on any keyed service.
   - Set `_meta.ui.domain` per host only if needed.
7. **Hosting:** always-on, stateless Streamable HTTP, a warm cache, a `/health` endpoint, and per-tool latency logs. These logs also support the "what I'd measure" README section.
8. **Reviewer kit:**
   - A README card with ChatGPT web steps for both routes, plus "refresh after updates" and "desktop web only".
   - A Claude custom-connector steps block as fallback (Free works).
   - A Loom.
   - No submission to the directory. Mention it as a next step with the realistic 1–5 week timeline.
9. **Fail soft without UI:** every answer must make sense as text, because the model may skip `show_homes`.

## Open questions and limits

- **Blocked:** developers.openai.com, help.openai.com and community.openai.com could not be fetched (DNS blocked in this session). Their claims rest on search snippets or OpenAI's GitHub skills. Allow those hosts and re-verify §5 and §6 before telling Ali exact menu names.
- **Plan matrix unverified:** whether Plus and Pro can add a custom MCP server (with UI) in December 2026 is contested in secondary sources. Test on whatever account Jordi has, and ask Ali which plan he will use.
- **Not found:** the exact payload or response size limits, widgetState size limits, and the format of ChatGPT's generated origin.
- **Not seen:** the full changelog entries for Sept–Nov 2026 beyond the Nov 30 origin change.
- **Search budget ran out:** the shared web-search budget for this turn was exhausted mid-research. Forum pain points are therefore thin; I could not search for further community complaints.
