# homefit

A ChatGPT app (an MCP Apps server, the standard OpenAI Apps/Plugins build on) that finds homes to rent or buy and accounts for every criterion you give it. Each search returns a receipt that marks each ask as applied, approximated, not checked, or declined. Each card says why the home fits and what to watch out for.

> **Demo data.** v1 runs on 123 synthetic listings in Austin, TX and the SF Peninsula, CA. They are not real homes and not for sale or rent. Every card and every tool response says so. No keyless US listings API exists, and this build uses no keys or sign-ups. A licensed feed plugs in behind the `ListingSource` interface in [`src/data/source.ts`](src/data/source.ts). Flood zones come from a demo table, not a FEMA check.

![Results at phone width](docs/screens/results-390.png)

## For reviewers

HomeFit is a ChatGPT app for finding a home to rent or buy in the US. You describe what you want in chat; ChatGPT calls the `search_homes` tool, and a widget shows a price-pin map of the matching homes over their cards, a receipt of how each ask was handled, and follow-ups (cheaper, compare, tour checklist). All listings are synthetic demo data: 123 made-up homes in Austin, TX and the SF Peninsula, CA. None are real or available.

**Why not Zillow's app in ChatGPT?** Zillow, Redfin, Realtor.com and Apartments.com all have ChatGPT apps, and each one previews listings and sends you back to its own site, its agents or its lender. homefit ranks only by fit to what you asked, says for every criterion whether it was applied, approximated, not checked or declined, and tells you what each home is missing. None of the portal apps documents that kind of receipt. The same idea as HiringCafe for jobs: the search works for the person searching.

**Live MCP server:** `https://homefit-theta.vercel.app/mcp` (Streamable HTTP, no auth).

**Add it in ChatGPT** (web; OpenAI's [Add custom MCP server](https://developers.openai.com/api/docs/guides/custom-mcp-server) guide, checked Dec 10, 2026): go to Plugins, select +, then **Add custom MCP server**. Enter a name, paste the URL above, choose no authentication, accept the risk warning, and select **Create as a plugin**. Then use it in a new chat. Developer mode isn't needed anymore. Which plans can add custom servers depends on the account and workspace.

**Run it locally** (Node 22+):

```bash
npm install
```

```bash
npm run dev
```

The server listens at `http://127.0.0.1:3000/mcp`. With it running, open MCP Inspector in a second terminal, choose transport **Streamable HTTP** and that URL, then Connect:

```bash
npx @modelcontextprotocol/inspector
```

To see the widget without ChatGPT, run `npm run harness` and open `http://127.0.0.1:4000/`.

**Asks to try:**

1. "Find a 2-bed rental in Austin under $2,600 that allows dogs and has in-unit laundry. A fenced yard would be nice. Safe neighborhood, lots of natural light." Shows the cards and the receipt; "safe neighborhood" is declined (fair housing) and "natural light" is marked not checked.
   ![Results](docs/screens/results-900.png)
2. "Compare the top 3." Side by side, with a verdict and what each home gives up.
   ![Compare](docs/screens/compare-900.png)
3. "Tell me more about 4508 Gattis School Rd." Monthly cost and every check with its source.
   ![Detail](docs/screens/detail-900.png)
4. "A 3-bed house to buy in San Mateo under $1.6M, within 25 minutes of Stanford." No exact matches, so it shows the closest homes, what each misses, which filters to drop, and that San Carlos next door has one that fits.
   ![Near misses](docs/screens/near-misses-400.png)

[`docs/DECISIONS.md`](docs/DECISIONS.md) is the decision log: why each choice was made, and what the research does not support.

## Quick start

Needs Node 22 or later.

```bash
npm install
```

```bash
npm run dev
```

The MCP server listens at `http://127.0.0.1:3000/mcp` (stateless Streamable HTTP, POST only). Set `PORT` to change the port.

### Try it in MCP Inspector

With `npm run dev` running, in a second terminal:

```bash
npx @modelcontextprotocol/inspector
```

In the Inspector UI, pick transport **Streamable HTTP**, URL `http://127.0.0.1:3000/mcp`, then Connect. Under Tools, run `search_homes` with, for example:

```json
{ "mode": "rent", "place": "Austin, TX", "max_price": 2600, "beds_min": 2, "pets": ["dog"],
  "must_have": ["in_unit_laundry"], "other_requests": ["safe neighborhood", "lots of natural light"] }
```

Read `structuredContent` for the receipt (`criteria`) and the cards (`homes`). Under Resources, `ui://homefit/app.html` is the widget (`text/html;profile=mcp-app`).

The CLI mode works without a browser:

```bash
npx @modelcontextprotocol/inspector --cli http://127.0.0.1:3000/mcp --transport http --method tools/list
```

### See the widget

```bash
npm run harness
```

Open `http://127.0.0.1:4000/`. The harness is a small MCP Apps host. It loads the widget in a sandboxed iframe, connects to it with the official ext-apps `AppBridge`, and delivers a real `search_homes` result. It also forwards the widget's `tools/call` to the real server, so View, Compare and Map view all work. `http://127.0.0.1:4000/legacy` runs the same widget against a mock `window.openai`, to show the legacy fallback.

## Tests

```bash
npm test
```

This builds the widget, typechecks, then runs:

| Level | Where | What |
|---|---|---|
| Unit | `test/unit` | Filters and ranking, the receipt, relaxation, place resolution, the fair-housing lexicon (15 declined, 15 allowed), monthly cost to the cent, the 28-query bank from `notes/research/04-user-needs.md`, the tool-call log line including a guard that no input text reaches it, and checks that the committed data and widget match their generators. |
| Integration | `test/integration` | Starts the HTTP server on a random port and calls every tool and the widget resource with the SDK's real MCP client. Also checks `/health` on both the local server and the Vercel function, and that a real tool call writes one log line to stdout. |
| Widget | `test/widget` | Headless Chromium renders the widget in the harness's MCP Apps host. It checks the `ui/initialize` handshake, inline first render, six cards, receipt chips, watch-outs, demo label, detail through `tools/call`, `ui/update-model-context`, compare through `ui/message`, the inline and fullscreen pin maps (price labels, pin-to-card highlighting from pointer and keyboard, the commute anchor), frame sizing, the `window.openai` fallback, and no console errors. `conversation.test.ts` plays a five-turn conversation (search, strict re-run, cheaper, compare, tour checklist) and checks that the criteria carry over. It writes the screenshots in `docs/screens/`. |

## What's in it

| Tool | Does | Widget |
|---|---|---|
| `search_homes` | Filters, ranks and explains. Returns the receipt, up to 10 cards (default 6), the count of stale listings hidden, and one suggested relaxation when fewer than 3 match. | Results view: a price-pin map over the cards |
| `get_home` | One home: itemized monthly cost and every check with source and date. | Detail view |
| `compare_homes` | 2 to 4 homes side by side, and what each gives up against the best. | Compare view |
| `estimate_monthly_cost` | Principal and interest, tax, insurance, PMI and HOA, with assumptions. | Text only |

All four are read-only (`readOnlyHint: true`, `destructiveHint: false`, `openWorldHint: false`). There is no server-side LLM, database or key. ChatGPT turns the request into the tool input, and the server applies it with plain code.

Layout:

- `src/core`: search, receipt, ranking, places, fair-housing lexicon, monthly cost, input and output schemas.
- `src/data`: the place gazetteer and the `ListingSource` seam. `data/demo-listings.json` is built by `npm run data:generate` (fixed seed).
- `src/server`: the MCP server (`mcp.ts`), the stateless HTTP handler (`http.ts`), the local server (`dev.ts`), the one tool-call log line (`telemetry.ts`) and the `/health` payload (`health.ts`).
- `src/widget/main.ts` and `src/widget/app.html`: the widget, on the ext-apps `App` client with `window.openai` as a legacy fallback. `npm run widget:build` bundles them with esbuild into `src/widget/html.ts`, which the server serves. `npm run widget:render -- '<search_homes args>'` renders the results view with no browser and checks the pin map's geometry, for environments where Playwright can't fetch Chromium.
- `harness/`: the local MCP Apps host used by `npm run harness` and the widget tests.
- `api/mcp.ts`, `api/health.ts` and `vercel.json`: the Vercel Function entries; `/mcp` and `/health` rewrite to them.

## How it handles real requests

[`docs/QUERY-BANK.md`](docs/QUERY-BANK.md) runs 25 requests from the user research through the real `search_homes` and shows what happened to each. Only 2 of the 25 had every ask applied as written. 19 asked for something the listing data has no field for, such as an RV gate or "move-in ready", and each of those comes back marked not checked rather than silently dropped. 3 were declined on fair-housing grounds. 7 found no homes, and 6 of those came back with a filter to relax or near misses to look at. A test fails if the table and the code drift apart, so the numbers stay true. The asks marked not checked are the backlog: each one is a field worth extracting from listing descriptions, the way HiringCafe extracts fields from job posts. Two have already moved off it: `year_built_min` and `days_on_market_min` turned #15's "built after 2000" and #16's "sitting 60+ days" from not checked into applied, and the table's "What changed because of this table" section records which rows moved and what is still missing.

## Business model

Searching stays free, and ranking is never for sale. OpenAI's app rules bar ads inside an app, and paying for referrals on mortgages, title or brokerage runs into RESPA Section 8 and state licensing. So revenue, if it comes, is a flat subscription for property managers and listing agents: demand data (what renters and buyers ask for that their listings don't say) and listing-quality tools. Never leads, and never placement. Details in `notes/research/08-monetization.md`.

## Cut, on purpose

- **Saved searches and alerts:** need storage, email and a write tool with approval.
- **Photos and schools:** no free licensed source.
- **Crime, "safe neighborhood", noise, Walk Score:** fair-housing risk or branding rules. "Safe neighborhood" is declined with an explanation, not ignored.
- **Embeddings and reranking:** no visible gain at 123 listings. Worth revisiting at real-data scale.
- **ChatGPT directory submission:** review takes weeks; the server URL works today.

The reasons for each are in [`docs/DESIGN.md`](docs/DESIGN.md#10-cut-and-why).

## What I'd measure

Every tool call writes one JSON line to stdout, which Vercel captures. A search looks like this:

```json
{"event":"tool_call","tool":"search_homes","ok":true,"duration_ms":15.5,"mode":"rent","metro":"austin",
 "filters":["max_price","beds_min","must_have","nice_to_have","pets","other_requests"],
 "must_have":["in_unit_laundry"],"nice_to_have":["fenced_yard"],
 "shown":6,"total_matches":10,"zero_result":false,
 "near_misses":0,"single_changes":false,"relaxation":false,"nearby":false,
 "receipts":{"applied":7,"approximated":0,"unverified":0,"declined":0,"unsupported":1}}
```

| Field | What it is for |
|---|---|
| `tool`, `ok`, `error_kind` | Which tool ran and whether it answered. `error_kind` is one of `place_not_covered`, `not_found`, `bad_ids`, `unhandled`. |
| `duration_ms` | Latency of the handler itself. |
| `mode`, `metro` | Rent against buy, and which covered area. `metro` is `austin`, `sf_peninsula` or `unresolved`. |
| `filters` | Which filter categories the model set, by field name, in schema order. |
| `must_have`, `nice_to_have` | The tags asked for, from the fixed tag enum. Says which features people actually want. |
| `shown`, `total_matches`, `zero_result` | How many homes matched and how many the widget got. |
| `near_misses`, `single_changes`, `relaxation`, `nearby` | Which recovery paths a thin result offered. |
| `receipts` | The receipt's lines counted by their own status: `applied`, `approximated`, `unverified`, `declined`, `unsupported`. |
| `id_count`, `found`, `not_found` | `get_home` and `compare_homes`: how many ids came in and how many resolved. Bad ids mean the model is inventing them or losing the last result. |
| `with_criteria` | `compare_homes`: whether the model carried the search criteria over, which is what makes the verdicts honest. |
| `state` | `estimate_monthly_cost`: the two-letter state, which picks the tax and insurance rates. |

The metrics I'd watch, in the order I'd act on them:

- **Tool success rate.** `ok` over all lines, per tool. A rising `place_not_covered` rate says the coverage claim in the tool description is not landing.
- **Latency.** p50 and p95 of `duration_ms`, per tool.
- **Zero-result rate.** `zero_result` over search lines, split by `metro` and `mode`. This is the number that says whether the catalog or the filters are wrong.
- **Near-miss recovery rate.** How often a `zero_result` search is followed by a search that finds homes. The fallback fields say what was offered, so a low recovery rate with `relaxation: true` means the suggestion was offered and ignored, which is a copy problem, not a data problem.
- **Refinement rate.** `exclude_ids` in `filters` marks a "show me others" refinement outright. Other refinements read as repeated search lines with the same `mode` and `metro` and a changed `filters` set. A conversation id would make this exact, and the server deliberately does not receive one.
- **Compare rate.** `compare_homes` lines over search lines, and `with_criteria` within them.
- **Criteria declined rate.** `receipts.declined` over search lines. This is the fair-housing signal. It counts how often someone asks for something the server refuses to filter on, so I can tell whether the refusal text is doing its job.
- **Approximated and not-stated rates.** `receipts.approximated` and `receipts.unverified` are the backlog of what users ask that the data cannot confirm yet. `unsupported` is the same for asks that fit no field at all. Those three counts decide which field to add next.

Clicks through to a listing cannot be measured yet, because the demo cards have no outbound link to click. Real listings would carry a source URL, and the click would be the one event worth adding.

These match what HiringCafe's privacy policy and connector docs say its own ChatGPT app records, as far as search results quoting those pages show (see [`notes/research/07-judging.md`](notes/research/07-judging.md)): tool success, result counts and the filter categories used, never the raw prompt. Nothing in the conversation beyond the structured tool input reaches this server, so there is nothing else it could log. The line never carries the `place` string as typed, the `other_requests` text, an address, a listing id, a header, an IP or any user identifier. `src/server/telemetry.ts` holds that rule in one place, and `test/unit/telemetry.test.ts` fails if a distinctive string from the input ever reaches a line.

The lines sit in Vercel's log view. Nothing aggregates them yet.

## Future direction: real data at scale

Demo data and a RentCast snapshot get the app working; they aren't the plan. The plan is to own the listing pipeline the way HiringCafe owns job postings: find every rental from county parcel records, learn which property-management software each manager uses, take listings straight from that software with permission (Buildium's public feed now, partner feeds from AppFolio, Yardi and Entrata next, as Dwellsy already does), collapse duplicates on the county parcel ID, and drop a listing the day it leaves its source. Homes for sale come from the MLS through a brokerage, starting with a RESO Web API adapter tested on Austin's Unlock MLS reference data. No scraping. The full plan, with phases and the numbers that would show it's working, is in [`docs/REAL-DATA-PLAN.md`](docs/REAL-DATA-PLAN.md).

### Loading a RentCast snapshot

With a free RentCast key in your shell (never in Vercel or the repo): `RENTCAST_API_KEY=… npm run data:rentcast`. Add `--dry-run` first to see the four calls it would make. It stops for good after 10 attempts, writes `data/rentcast-snapshot.json`, and the server then serves those listings instead of the demo data. Revoke the key afterwards.

## Live server

Deployed on Vercel Hobby (free tier): `https://homefit-theta.vercel.app/mcp`. Add it in ChatGPT under Plugins → + → **Add custom MCP server**, with no authentication; developer mode isn't needed. Other deployment URLs sit behind Vercel Authentication; use this one.

`GET /health` says which snapshot is loaded without calling anything:

```bash
curl https://homefit-theta.vercel.app/health
# {"ok":true,"data":{"kind":"demo","asOf":"2026-12-09","listings":123},"version":"1.0.0"}
```

## Not done yet

- Ran in ChatGPT (free plan) on Dec 10: search, chip tap, Show cheaper, compare, tour checklist and near misses all rendered and worked.
- `preferredDisplayMode: "inline"` is set on the resource, but where ChatGPT reads it is unverified.
- Commute times are estimates, not routing: straight-line distance times a road factor, a few km of city streets, then freeway speed. They land within about 5 minutes of typical drive times on the pairs in `test/unit/commute.test.ts`. Flood zones are demo values.
- The pin map shows relative positions, not streets: it is drawn from each home's lat/lng as inline SVG, with no tiles, because the widget loads nothing over the network. The screenshots above predate the inline map and have not been regenerated.

See [`docs/DESIGN.md`](docs/DESIGN.md) for the full design and what was cut on purpose, and [`CHANGELOG.md`](CHANGELOG.md) for what each pass built.
