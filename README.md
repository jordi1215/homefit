# homefit

A ChatGPT app that finds homes to rent or buy and accounts for every criterion you give it. Each search returns a receipt that marks each ask applied, approximated, not checked or declined, and each card says why the home fits and what to watch out for.

> **Demo data.** v1 runs on 123 synthetic listings in Austin, TX and the SF Peninsula, CA. They are not real homes and not for sale or rent. Every card and every tool response says so. No keyless US listings API exists, and this build uses no keys, so a licensed feed plugs in behind the `ListingSource` interface in [`src/data/source.ts`](src/data/source.ts). The RentCast snapshot loader is built and tested and has never been run with a key. Flood zones are demo values, not a FEMA check.

![Results at phone width](docs/screens/results-390.png)

## Try it

**MCP server:** `https://homefit-theta.vercel.app/mcp`. Streamable HTTP, no auth, no login before the first search.

Add it in ChatGPT on the web, following OpenAI's [Add custom MCP server](https://developers.openai.com/api/docs/guides/custom-mcp-server) guide, checked Dec 10, 2026:

1. Go to Plugins and select **+**, then **Add custom MCP server**.
2. Enter a name, paste the URL above, choose no authentication, and accept the risk warning.
3. Select **Create as a plugin**, then use it in a new chat.

Developer mode is not needed. Whether an account can add a custom server depends on its plan and workspace.

Asks to try:

1. "Find a 2-bed rental in Austin under $2,600 that allows dogs and has in-unit laundry. A fenced yard would be nice. Safe neighborhood, lots of natural light." Shows the cards and the receipt. "Safe neighborhood" is declined on fair-housing grounds, and "natural light" comes back not checked.
   ![Results](docs/screens/results-900.png)
2. "Compare the top 3." Side by side, with a verdict and what each home gives up.
   ![Compare](docs/screens/compare-900.png)
3. "Tell me more about 4508 Gattis School Rd." Monthly cost and every check with its source.
   ![Detail](docs/screens/detail-900.png)
4. "A 3-bed house to buy in San Mateo under $1.6M, within 25 minutes of Stanford." No exact match, so it shows the closest homes, what each misses, which filters to drop, and a home in San Carlos next door that fits.
   ![Near misses](docs/screens/near-misses-400.png)

## Why not Zillow's app in ChatGPT?

Zillow, Redfin, Realtor.com and Apartments.com all have ChatGPT apps, and each one previews listings and sends you back to its own site, its agents or its lender. homefit ranks only by fit to what you asked, says for every criterion whether it was applied, approximated, not checked or declined, and tells you what each home is missing. None of the portal apps documents that kind of receipt. This comparison rests on press coverage and the portals' public pages, not on running their apps on the same prompt.

## How it handled real requests

[`docs/QUERY-BANK.md`](docs/QUERY-BANK.md) runs 25 requests from the user research through the real `search_homes`, one row each. Only 2 of the 25 had every ask applied as written. 19 asked for something the listing data has no field for, such as an RV gate or "move-in ready", and each comes back marked not checked rather than silently dropped. 3 were declined on fair-housing grounds. 7 found no homes, and 6 of those offered a filter to relax or near misses. A test fails if the table and the code drift apart.

The asks marked not checked are the backlog. Each is a field worth extracting from listing descriptions, the way HiringCafe extracts fields from job posts. Two came off it that way: `year_built_min` and `days_on_market_min` turned "built after 2000" and "sitting 60+ days" from not checked into applied.

**The description reader is built, and it is off today because no source here carries description text.** `src/data/extract.ts` reads a listing's prose and returns each fact with the exact words that state it: the 11 checkable features, plus six no feed has a field for (fireplace, wood floors, no carpet, primary bedroom on the main floor, RV parking, no broker fee). It is rule-based, so no model call and no network, and it is tuned for precision: "room to build an ADU", "community pool" and "needs a new roof" read as nothing rather than a guess. The data boundary runs it once per load, a fact fills a feature the structured data left open and never one a field answered, and the quote rides onto the card, the receipt and the detail checks. RentCast publishes no description field and does not take listings from the MLS, where agent remarks live, so the reader finds nothing here and those asks stay not checked; no listing in this repo was given invented text to hide that. The first feed with remarks ([`docs/REAL-DATA-PLAN.md`](docs/REAL-DATA-PLAN.md)) has one field to set, and it would answer six asks the table marks not checked today, on rows 1, 3, 6, 21 and 22.

## What it measures

Every tool call writes one JSON line to stdout, which Vercel captures: the tool, whether it answered, its latency, the mode and metro, the filter categories the model set, the result counts, the recovery paths offered, and the receipt's lines counted by status. Never the raw prompt, and nothing in the conversation beyond the structured tool input reaches the server. The metrics I would watch first:

- Tool success rate and latency, p50 and p95, per tool.
- Zero-result rate by metro and mode, and how often a zero-result search is followed by one that finds homes.
- Criteria declined rate, the fair-housing signal: how often someone asks for something the server refuses to filter on.
- Approximated and not-stated rates, which say which field to add next.

Latency is measured, not assumed: `npm run bench` times all four tools against the real server over 500 searches a run, and `search_homes` sits at a p50 of 0.68 ms and a p95 of 1.19 ms (median of 5 runs), which is the server's own compute and excludes the network and Vercel's cold start.

Clicks to a listing cannot be measured yet, because demo cards carry no outbound link. Every field, the metric it feeds and what is left out on purpose are in [`docs/MEASUREMENT.md`](docs/MEASUREMENT.md).

## Real data at scale

Demo data and a RentCast snapshot get the app working, and neither is the plan. The plan is to own the listing pipeline the way HiringCafe owns job postings: find every rental from county parcel records, map owners to managers and managers to their property-management software, take listings from that software with permission starting with Buildium's public feed, dedupe on the parcel ID, and drop a listing the day it leaves its source. For-sale homes come from the MLS through a brokerage over a RESO Web API adapter, and nothing is scraped. The phases and the numbers that would show it working are in [`docs/REAL-DATA-PLAN.md`](docs/REAL-DATA-PLAN.md).

## Business model

Searching stays free, and ranking is never for sale. OpenAI's app rules bar ads inside an app, and paying for referrals on mortgages, title or brokerage runs into RESPA Section 8 and state licensing. So revenue, if it comes, is a flat subscription for property managers and listing agents: demand data, meaning what renters and buyers ask for that their listings do not say, and listing-quality tools. Never leads, and never placement. Details in [`notes/research/08-monetization.md`](notes/research/08-monetization.md).

## Cut, on purpose

- **Saved searches and alerts.** They need storage, email and a write tool with approval.
- **Photos and schools.** No free licensed source.
- **Crime, "safe neighborhood", noise, Walk Score.** Fair-housing risk or branding rules. "Safe neighborhood" is declined with an explanation, not ignored.
- **Embeddings and reranking.** No visible gain at 123 listings. Worth revisiting at real-data scale.
- **ChatGPT directory submission.** Review takes weeks, and the server URL works today.

The reasons are in [`docs/DESIGN.md`](docs/DESIGN.md#10-cut-and-why).

## Not done yet

- The only live ChatGPT run was Dec 10, on the free plan. Search, chip tap, Show cheaper, compare, tour checklist and near misses all worked. Several passes have landed since, including the inline map.
- Nobody has seen the widget in a browser since the map landed. Its tests need Chromium, which the sandbox these passes were built in cannot download, and CI uploads `docs/screens/` as an artifact instead of committing it, so the screenshots above still show the cards with no map over them.
- `preferredDisplayMode: "inline"` is set on the resource, but where ChatGPT reads it is unverified.
- Commute times are estimates, not routing. They land within about 5 minutes of real drive times on the six city pairs in `test/unit/commute.test.ts`.
- The pin map shows relative positions, not streets. It is inline SVG from each home's coordinates, with no tiles, because the widget loads nothing over the network.

## For developers

Node 22 or later.

```bash
npm install
npm run dev        # MCP server on http://127.0.0.1:3000/mcp, stateless Streamable HTTP, POST only
npm run inspector  # MCP Inspector: pick transport Streamable HTTP and that URL
npm run harness    # the widget in a local MCP Apps host on http://127.0.0.1:4000/
npm test           # widget build, typecheck, then every test
```

In the Inspector, `structuredContent` carries the receipt (`criteria`) and the cards (`homes`), and the widget is the resource `ui://homefit/app.html`. `test/fixtures/query-bank.ts` holds 25 ready-made tool inputs to paste. Adding `--cli <url> --transport http --method tools/list` lists the tools with no browser, against the local server or the live one. `http://127.0.0.1:4000/legacy` runs the same widget against a mock `window.openai`, the legacy fallback.

The four tools are `search_homes`, `get_home`, `compare_homes` and `estimate_monthly_cost`, specified in [`docs/DESIGN.md`](docs/DESIGN.md#4-mcp-tools). All are read-only and return text as well as structured output, so they work without the widget. There is no server-side LLM, database or key: ChatGPT turns the request into the tool input, and the server applies it with plain code.

| Level | Where | What |
|---|---|---|
| Unit | `test/unit` | Filters, ranking, the receipt, relaxation, near misses, places, commute, the fair-housing lexicon, monthly cost, the query bank, the log line, the generators. |
| Integration | `test/integration` | The real server over the SDK's MCP client: every tool, the widget resource, `/health` locally and on Vercel. |
| Widget | `test/widget` | Headless Chromium in the harness host: first render, both pin maps, the detail and compare round trips, the `window.openai` fallback, and a five-turn conversation. Writes `docs/screens/`. |

`npx vitest run test/unit test/integration` is 228 of 228 and needs no browser. `npm test` adds the widget layer, which needs Chromium. Each level's cases are listed in [`docs/DESIGN.md`](docs/DESIGN.md#7-test-plan).

Layout:

- `src/core`: search, receipt, ranking, places, the fair-housing lexicon, monthly cost, schemas.
- `src/data`: the gazetteer and the `ListingSource` seam. `npm run data:generate` writes `data/demo-listings.json` from a fixed seed.
- `src/server`: the MCP server, the stateless HTTP handler, the local server, the log line, `/health`.
- `src/widget`: the widget on the ext-apps `App` client. `npm run widget:build` bundles it into the string the server serves, and `npm run widget:render -- '<search_homes args>'` renders the results view with no browser and checks the pin map's geometry.
- `harness/`, `api/` and `vercel.json`: the local MCP Apps host, and the Vercel functions behind `/mcp` and `/health`.

For real listings, put a free RentCast key in your shell and never in the repo or in Vercel: `RENTCAST_API_KEY=… npm run data:rentcast`. Add `--dry-run` first to see the four calls it would make. It stops for good after 10 attempts and writes `data/rentcast-snapshot.json`, which the server then serves instead of the demo data. Revoke the key afterwards.

`GET /health` says which snapshot is loaded without calling anything:

```bash
curl https://homefit-theta.vercel.app/health
# {"ok":true,"data":{"kind":"demo","asOf":"2026-12-09","label":"Demo data, not for sale","listings":123},"version":"1.0.0"}
```

The server runs on Vercel Hobby, the free tier. Other deployment URLs sit behind Vercel Authentication, so use the one above.

[`docs/DESIGN.md`](docs/DESIGN.md) is the full design. [`docs/DECISIONS.md`](docs/DECISIONS.md) says why each choice was made and what the research does not support, and [`CHANGELOG.md`](CHANGELOG.md) says what each pass built.
