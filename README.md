# homefit

A ChatGPT app that finds homes to rent or buy and accounts for every criterion you give it. Each search returns a receipt that marks each ask applied, approximated, not checked or declined, and each card says why the home fits and what to watch out for.

> **Real listings, as a snapshot.** The server answers from 2,804 real listings in Austin, TX, the SF Peninsula and the South Bay around Cupertino, taken from RentCast on Dec 12, 2026. Every card, tool response and the `search_homes` description says they are as of that date and not live, so price and availability need checking with the listing. RentCast has no field for pets, laundry, yard, garage or flood zone, so those come back marked not checked on every home rather than guessed. The 123 synthetic listings the app was built on are still there behind `HOMEFIT_DATA=demo`, which the tests and screenshots use.

![Results at phone width](docs/screens/results-390.png)

## What the research found

homefit was built around research into what home searchers say they want and what frustrates them. The full notes are in [`notes/research/`](notes/research/SUMMARY.md); the user side is [`04-user-needs.md`](notes/research/04-user-needs.md). Evidence came from published surveys (NAR, Zillow, Redfin), app-store and forum complaints (Zillow reviews, Blind threads) and the portals' own pages. Most of it was read from search-result snippets rather than the full reports, and each claim in the notes is tagged sourced or inference.

1. **The hard part is the match, not the supply.** 56% of buyers in NAR's 2025 profile called finding the right property the hardest step, and recent Zillow reviews complain that filters return homes they should have excluded, such as a "no HOA" filter showing HOA homes. *Drove:* the receipt, which marks every ask applied, approximated, not checked or declined instead of silently dropping it.
2. **What people ask for is mostly not a listing field.** Of the 25 real requests in the query bank, 19 asked for something no feed has a field for, like an RV gate, no carpet or "move-in ready". *Drove:* "not stated in listing" as its own state that never hard-filters a home out, near misses when nothing fits, and the description reader that turns prose into quoted facts.
3. **Some asks are about people, not homes.** 3 of the 25 requests asked for things like a "safe neighborhood" or a "family-friendly" area, which describe who lives there and are fair-housing risks to filter on. *Drove:* filter on the home and nearby places only, decline those asks in one line on the receipt, and keep searching on the rest.
4. **Stale and fake listings are the loudest single complaint.** Already-sold "ghost" listings lead the portal complaints, and 43% of US renters report meeting a fraudulent listing (Apartment List). homefit can't fix the upstream feed, so the notes treat this as a basic requirement rather than the pitch, which is an inference. *Drove:* the snapshot date on every card, hiding listings not seen in 14+ days, and the price and size checks that flag numbers too low to be real.
5. **The portals already have ChatGPT apps, and they send you back to their own site.** *Drove:* ranking only by fit, with no agent, lender or partner in the order. That the portal apps work this way comes from press coverage and their public pages, not from running them side by side.

## Try it

**MCP server:** `https://homefit-theta.vercel.app/mcp`. Streamable HTTP, no auth, no login before the first search.

Add it in ChatGPT on the web, following OpenAI's [Add custom MCP server](https://developers.openai.com/api/docs/guides/custom-mcp-server) guide, checked Dec 10, 2026:

1. Go to Plugins and select **+**, then **Add custom MCP server**.
2. Enter a name, paste the URL above, choose no authentication, and accept the risk warning.
3. Select **Create as a plugin**, then use it in a new chat.

Developer mode is not needed. Whether an account can add a custom server depends on its plan and workspace.

Asks to try, with what the snapshot returns. The screenshots are from the demo data, because the widget tests pin it so the pictures stay the same from run to run.

1. "Find a 2-bed rental in Austin under $2,600, built after 2000, within 20 minutes of UT Austin, that allows dogs. Safe neighborhood, lots of natural light." Four homes, from $1,200 a month in Crestview to $2,425 in East Austin. "Safe neighborhood" is declined on fair-housing grounds, "natural light" has no data, and "allows dogs" comes back not checked, because no listing in the feed says, so all four stay in with "Dogs allowed: not stated" on each card.
   ![Results](docs/screens/results-900.png)
2. "Compare the top 3." Side by side, with a verdict per question: the cheapest month, the most space, the shortest commute, and what each home gives up.
   ![Compare](docs/screens/compare-900.png)
3. "Tell me more about 1911 Hearthside Dr." Monthly cost and every check with its source, including which features the listing does not state, to ask about on a tour.
   ![Detail](docs/screens/detail-900.png)
4. "A 2-bed rental near Caltrain in Menlo Park under $4,000." No exact match, so it shows the closest homes and what each misses ($195 over, or one bedroom short), which filter to drop and how many each would add, and two homes in San Carlos that fit.
   ![Near misses](docs/screens/near-misses-400.png)
5. "A 3-bed home to buy in Austin under $500K that has sat 60+ days, so I can negotiate." 49 homes, from $200,000, and a card for a home listed over a year says so, with "ask why".

## Why a snapshot, and how it would refresh

RentCast's free plan allows 50 calls a month, and a search that called it live would spend one per question and wait on it. So `npm run data:rentcast` makes seven calls (rent and sale in each of the three areas, and a second Peninsula sale call, since the first came back mostly East Bay), skips any it has already saved, and the server answers from the saved file: a search runs in-process, at a p95 of about 1.8 ms over all 2,804 listings. That is also how HiringCafe works: it indexes job posts ahead of time and searches its own index, rather than querying each company's site per search.

In production a scheduled job (a weekly cron in GitHub Actions or Vercel) would run the same four calls, commit the new snapshot and redeploy: about 17 calls a month, under the free limit. Listings carry the date they were last seen, a listing not seen for 14 days is hidden as stale, and every card carries the snapshot date, so a stale result says so. Loading the snapshot also drops the same unit listed once per building, and marks a price far below its neighbors (a $32,000 timeshare share, a one-room rental listed as a 6-bed) with "check it's the whole home" and ranks it lower.

## Why not Zillow's app in ChatGPT?

Zillow, Redfin, Realtor.com and Apartments.com all have ChatGPT apps, and each one previews listings and sends you back to its own site, its agents or its lender. homefit ranks only by fit to what you asked, says for every criterion whether it was applied, approximated, not checked or declined, and tells you what each home is missing. None of the portal apps documents that kind of receipt. This comparison rests on press coverage and the portals' public pages, not on running their apps on the same prompt.

## How it handled real requests

[`docs/QUERY-BANK.md`](docs/QUERY-BANK.md) runs 25 requests from the user research through the real `search_homes` on the demo data, one row each. Only 2 of the 25 had every ask applied as written. 19 asked for something the listing data has no field for, such as an RV gate or "move-in ready", and each comes back marked not checked rather than silently dropped. 3 were declined on fair-housing grounds. 7 found no homes, and 6 of those offered a filter to relax or near misses. A test fails if the table and the code drift apart.

The asks marked not checked are the backlog. Each is a field worth extracting from listing descriptions, the way HiringCafe extracts fields from job posts. Two came off it that way: `year_built_min` and `days_on_market_min` turned "built after 2000" and "sitting 60+ days" from not checked into applied.

**The description reader is built, and it is off today because no source here carries description text.** `src/data/extract.ts` reads a listing's prose and returns each fact with the exact words that state it: the 11 checkable features, plus six no feed has a field for (fireplace, wood floors, no carpet, primary bedroom on the main floor, RV parking, no broker fee). It is rule-based, so no model call and no network, and it is tuned for precision: "room to build an ADU", "community pool" and "needs a new roof" read as nothing rather than a guess. The data boundary runs it once per load, a fact fills a feature the structured data left open and never one a field answered, and the quote rides onto the card, the receipt and the detail checks. RentCast publishes no description field and does not take listings from the MLS, where agent remarks live, so the reader finds nothing here and those asks stay not checked; no listing in this repo was given invented text to hide that. The first feed with remarks ([`docs/REAL-DATA-PLAN.md`](docs/REAL-DATA-PLAN.md)) has one field to set, and it would answer six asks the table marks not checked today, on rows 1, 3, 6, 21 and 22.

## What it measures

Every tool call writes one JSON line to stdout, which Vercel captures: the tool, whether it answered, its latency, the mode and metro, the filter categories the model set, the result counts, the recovery paths offered, and the receipt's lines counted by status. Never the raw prompt, and nothing in the conversation beyond the structured tool input reaches the server. The metrics I would watch first:

- Tool success rate and latency, p50 and p95, per tool.
- Zero-result rate by metro and mode, and how often a zero-result search is followed by one that finds homes.
- Criteria declined rate, the fair-housing signal: how often someone asks for something the server refuses to filter on.
- Approximated and not-stated rates, which say which field to add next.

Latency is measured, not assumed: `npm run bench` times all four tools against the real server over 500 searches a run, and `search_homes` sits at a p50 of 0.96 ms and a p95 of 1.81 ms on the real snapshot (one run; 0.68 and 1.19 ms on the demo data, median of 5 runs), which is the server's own compute and excludes the network and Vercel's cold start.

Clicks to a listing cannot be measured yet, because RentCast gives no listing URL, so cards carry no outbound link. Every field, the metric it feeds and what is left out on purpose are in [`docs/MEASUREMENT.md`](docs/MEASUREMENT.md).

## Real data at scale

A RentCast snapshot gets the app working on real homes, and it is not the plan. The plan is to own the listing pipeline the way HiringCafe owns job postings: find every rental from county parcel records, map owners to managers and managers to their property-management software, take listings from that software with permission starting with Buildium's public feed, dedupe on the parcel ID, and drop a listing the day it leaves its source. For-sale homes come from the MLS through a brokerage over a RESO Web API adapter, and nothing is scraped. That pipeline also brings the descriptions, pet policies and photos RentCast lacks. The phases and the numbers that would show it working are in [`docs/REAL-DATA-PLAN.md`](docs/REAL-DATA-PLAN.md).

## Business model

Searching stays free, and ranking is never for sale. OpenAI's app rules bar ads inside an app, and paying for referrals on mortgages, title or brokerage runs into RESPA Section 8 and state licensing. So revenue, if it comes, is a flat subscription for property managers and listing agents: demand data, meaning what renters and buyers ask for that their listings do not say, and listing-quality tools. Never leads, and never placement. Details in [`notes/research/08-monetization.md`](notes/research/08-monetization.md).

## Cut, on purpose

- **Saved searches and alerts.** They need storage, email and a write tool with approval.
- **Photos and schools.** No free licensed source. Each card says "no photo" where a photo would go, so an empty tile doesn't read as a broken one.
- **Crime, "safe neighborhood", noise, Walk Score.** Fair-housing risk or branding rules. "Safe neighborhood" is declined with an explanation, not ignored.
- **Embeddings and reranking.** No visible gain at 2,804 listings, where filters leave a few dozen homes to rank. Worth revisiting with description text.
- **ChatGPT directory submission.** Review takes weeks, and the server URL works today.

The reasons are in [`docs/DESIGN.md`](docs/DESIGN.md#10-cut-and-why).

## Not done yet

- The only live ChatGPT run was Dec 10, on the free plan and the demo data. Search, chip tap, Show cheaper, compare, tour checklist and near misses all worked. The real snapshot and the inline map have landed since.
- The snapshot is taken by hand. The scheduled refresh above is designed, not built.
- **School district boundaries are the next data source to add.** A tester asked to check that a home sits inside a given school district. RentCast has no district field, so the plan is to place each home's coordinates inside the public district boundary files the Census Bureau publishes, which are free. That is a fact about the home, so it stays within the fair-housing line, unlike school ratings. Not built yet.
- RentCast's own fields set the limits: no pets, laundry, yard, garage, description or flood zone, and about 1 in 5 listings has no year built. The Bay Area snapshot reaches the East Bay too, and a "Peninsula" search leaves East Bay and South Bay cities out. RentCast's first 20-mile Peninsula sale call returned no home in San Mateo, Redwood City or Burlingame; the second, 10 miles around Redwood City, added 394, so a Peninsula sale search now finds homes there.
- `preferredDisplayMode: "inline"` is set on the resource, but where ChatGPT reads it is unverified.
- Commute times are estimates, not routing. They land within about 5 minutes of real drive times on the six city pairs in `test/unit/commute.test.ts`.
- The map draws OpenStreetMap's own street tiles under the pins, credited on the map as its tile policy asks, and the widget's CSP names that one host. OpenStreetMap's free tiles are for light use and can be withdrawn; at scale this would move to a paid or self-hosted tile server. If tiles fail to load, the plain pin map shows instead.

## For developers

Node 22 or later.

```bash
npm install
npm run dev        # MCP server on http://127.0.0.1:3000/mcp, stateless Streamable HTTP, POST only
npm run inspector  # MCP Inspector: pick transport Streamable HTTP and that URL
npm run harness    # the widget in a local MCP Apps host on http://127.0.0.1:4000/
npm test           # widget build, typecheck, then every test
npm run verify:live  # the deployment end to end, as ChatGPT meets it: PASS or FAIL per step
```

In the Inspector, `structuredContent` carries the receipt (`criteria`) and the cards (`homes`), and the widget is the resource `ui://homefit/app-<hash>.html`, named by a hash of the built widget so a host that caches templates by URI fetches the new one after every widget change. `test/fixtures/query-bank.ts` holds 25 ready-made tool inputs to paste. Adding `--cli <url> --transport http --method tools/list` lists the tools with no browser, against the local server or the live one. `http://127.0.0.1:4000/legacy` runs the same widget against a mock `window.openai`, the legacy fallback.

The four tools are `search_homes`, `get_home`, `compare_homes` and `estimate_monthly_cost`, specified in [`docs/DESIGN.md`](docs/DESIGN.md#4-mcp-tools). All are read-only and return text as well as structured output, so they work without the widget. There is no server-side LLM, database or key: ChatGPT turns the request into the tool input, and the server applies it with plain code.

| Level | Where | What |
|---|---|---|
| Unit | `test/unit` | Filters, ranking, the receipt, relaxation, near misses, places, commute, the fair-housing lexicon, monthly cost, the query bank, the log line, the generators, the RentCast mapping and snapshot checks. |
| Integration | `test/integration` | The real server over the SDK's MCP client: every tool, the widget resource, `/health` locally and on Vercel. |
| Widget | `test/widget` | Headless Chromium in the harness host: first render, both pin maps, the detail and compare round trips, the `window.openai` fallback, and a five-turn conversation. Writes `docs/screens/`. |

`npx vitest run test/unit test/integration` is 333 of 333 and needs no browser. `npm test` adds the widget layer, which needs Chromium. Tests run on the demo data (`HOMEFIT_DATA=demo`), so a new snapshot changes no test. Each level's cases are listed in [`docs/DESIGN.md`](docs/DESIGN.md#7-test-plan).

Layout:

- `src/core`: search, receipt, ranking, places, the fair-housing lexicon, monthly cost, schemas.
- `src/data`: the gazetteer and the `ListingSource` seam. `npm run data:generate` writes `data/demo-listings.json` from a fixed seed.
- `src/server`: the MCP server, the stateless HTTP handler, the local server, the log line, `/health`.
- `src/widget`: the widget on the ext-apps `App` client. `npm run widget:build` bundles it into the string the server serves, and `npm run widget:render -- '<search_homes args>'` renders the results view with no browser and checks the pin map's geometry.
- `harness/`, `api/` and `vercel.json`: the local MCP Apps host, and the Vercel functions behind `/mcp` and `/health`.

To refresh the listings, put a free RentCast key in your shell and never in the repo or in Vercel: `RENTCAST_API_KEY=… npm run data:rentcast`. Add `--dry-run` first to see the seven calls it plans and which are already saved. It stops for good after 10 attempts, saves the raw responses to `data/raw/` (not committed) and writes `data/rentcast-snapshot.json`, which the server serves instead of the demo data. Revoke the key afterwards. `npm run data:rentcast -- --from-raw` rebuilds the snapshot from those saved responses with no key and no call, after a change to the mapping. `HOMEFIT_DATA=demo npm run dev` serves the demo data.

`GET /health` says which snapshot is loaded without calling anything:

```bash
curl https://homefit-theta.vercel.app/health
# {"ok":true,"data":{"kind":"rentcast","asOf":"2026-12-12","label":"RentCast listings as of Dec 12, 2026","listings":2804},"version":"1.0.0+<commit>","widget":"ui://homefit/app-<hash>.html","icon":"https://homefit-theta.vercel.app/icon.png?v=<hash>"}
```

`npm run verify:live` checks the deployment the way ChatGPT meets it: `/health`, then over MCP the tool list, the widget template (its street-map and "no photo" code, the tile host in both `_meta.ui.csp` and `openai/widgetCSP`, and that it is this checkout's build), the icon `initialize` advertises (200, PNG, its declared size, and `Cross-Origin-Resource-Policy: cross-origin` so ChatGPT may show it), a real Cupertino search, and finally that template rendered in Chromium under the CSP it declares, loading real OpenStreetMap tiles. It saves `verify-live.png` and exits 1 on any failure. Pass a URL to check another server: `npm run verify:live -- http://127.0.0.1:3000/mcp`.

The server runs on Vercel Hobby, the free tier. Other deployment URLs sit behind Vercel Authentication, so use the one above.

[`docs/DESIGN.md`](docs/DESIGN.md) is the full design. [`docs/DECISIONS.md`](docs/DECISIONS.md) says why each choice was made and what the research does not support, and [`CHANGELOG.md`](CHANGELOG.md) says what each pass built.

## License

All rights reserved. The code is public for review only; see [`LICENSE`](LICENSE).
