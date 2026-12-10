# homefit design, v1

Goal: a ChatGPT app that finds US homes (rent or buy) for whatever the user describes, and feels better to use than the portal apps already in ChatGPT. Due Fri Dec 11, 2026. The grader weighs the experience inside ChatGPT most.

This merges three inputs.
- **Page**: the research Page "ChatGPT Home Search App: Take-Home Research".
- **Slides**: the deck "ChatGPT Home Search App Market Research" (24 slides).
- **Branch**: `notes/` on `claude/nifty-carson-fmzo6c` (`SUMMARY.md` plus eight area files).

Facts below carry their origin. Claims I could not open at the source are marked *(unverified)*.

## 1. Summary

1. One product promise: **every criterion accounted for**. Each search returns a receipt that marks each ask as applied, approximated, unverified or declined. Each card says why it fits and what to watch out for.
2. Four tools, all read-only and login-free: `search_homes`, `get_home`, `compare_homes`, `estimate_monthly_cost`.
3. One widget resource with three views (results, detail, compare). The search tool renders the widget itself, so a search is one tool call, not two.
4. Results show inline as a card list. Fullscreen adds a pin map beside the list.
5. Listings come from a committed demo snapshot behind a `ListingSource` interface. A RentCast adapter plugs into the same interface when a key exists. Demo data is labelled as demo on every card.
6. Checks that run without keys: itemized monthly cost, FEMA flood zone (queried once at build, cached), distance-based commute estimate.
7. No server-side LLM, database or embeddings. ChatGPT parses the request into the tool schema, and the server filters, ranks and explains with plain code.
8. Hosted as a Vercel Function at `/mcp` (stateless Streamable HTTP). A local server plus a Cloudflare quick tunnel is the fallback for developer-mode testing.
9. Tests run at three levels: unit tests, a real MCP client against the running server, and a Playwright render of the widget with a host harness.
10. Cut on purpose: saved searches and alerts, photos, schools, transit, crime, directory submission, ads, referral revenue.

## 2. Where the inputs disagree

| # | Topic | Page | Slides | Branch | Choice and why |
|---|---|---|---|---|---|
| 1 | Realtor.com has a ChatGPT app? | Yes | **No** (slide 9) | Yes (Mar 2026) | **Yes.** Realtor.com's press release is dated Mar 30, 2026, and HousingWire and Inman covered it (web search, Dec 9). The slide is wrong. Zillow, Redfin, Realtor.com and Apartments.com are all in ChatGPT, and each routes users back to its own site. |
| 2 | Listing source | RentCast schema, MVP | RentCast, ATTOM, MLS via RESO later | RentCast snapshot of 4-6 metros | **Demo snapshot now, RentCast adapter ready.** No keyless US listings API exists. Scraper APIs break terms and MLS feeds take weeks (Branch `02`). Demo data needs no key and cannot run out of quota. See section 3. |
| 3 | Storage and search | In-memory ranking | Postgres + PostGIS, BM25 + embeddings + cross-encoder | Local snapshot | **In-memory typed array.** About 120 listings, one Vercel Function, 1.5 days. A database or reranker adds setup and cold-start time and no visible gain. |
| 4 | Render path | Separate `render_listings_widget(ids)`, model calls search first | "Send it all up front", first response feeds the widget | Separate `show_homes(ids)` | **Search renders itself.** A second call adds latency, and the model can skip it. The ID-only guard still holds because the server builds the cards from its own data. |
| 5 | Tool set | adds `save_search` (write), `explain_area` | `get_home`, `compare_homes`, `monthly_cost`, `commute` | adds `show_homes`, no save | **Four tools.** Saved searches need storage and email, and a write tool adds approval friction. Context lives in the conversation, so the model re-passes the full criteria each turn. `explain_area` and `commute` become fields on results. |
| 6 | Input schema | `location, mode, beds_min, commute_anchors[], exclude_flood_zones, sort` | `listing_type, area, min_beds, commute{}, must_have, nice_to_have[{text,weight}]` | one `criteria` object | **Hard and soft split from Slides, anchor array and flood flag from Page, receipt from Branch.** Soft wishes use a closed tag list, not free text with weights. See section 4. |
| 7 | Headline feature | Honest receipt, because RentCast has no description text | Vibe matching with embeddings | Description extraction only if a test call shows text | **The receipt.** RentCast carries no descriptions (Page), so extraction can't be the headline. Free-text "vibe" goes to `other_requests` and comes back marked unsupported. |
| 8 | Card imagery | Link out, no photos | Photo embeddings later | Street View or Mapbox static | **No photos, no fake ones.** Street View and Mapbox both need keys, and Google's terms bar mixing its imagery with a non-Google map (Branch `02`). The card shows a typed placeholder and links to the source. |
| 9 | Map | Map with commute areas shaded | PostGIS commute zones from a routing API | Mapbox everywhere | **Tile-less SVG pin map in v1.** No key, no CSP entries, loads instantly. Real tiles are a v2 flag. |
| 10 | Commute | Drive and transit anchors | Routing API, cached | Mapbox matrix, cut transit | **Straight-line distance times a road factor, marked `approximated`, drive only.** Mapbox matrix is an optional upgrade when a token exists. |
| 11 | Persona | Relocator, first-time buyer, renter | Renter first (beachhead) | Demo is a buyer query | **Renter-first demo, buyer supported.** Slides give the strongest reason (highest AI use, mobile, fast loop). The fixtures cover both modes so the buyer demo from Branch still runs. |
| 12 | Results per search | 8 | 5-8 | Up to 10 | **Default 6, max 10.** Six fit one inline list without scrolling much. |
| 13 | Measuring quality | Receipt per search | Golden prompts, NDCG@10 | 28-query bank | **28-query bank as automated tests, plus a 12-prompt manual golden set in ChatGPT.** Skip NDCG. A hand-labelled ranking set is too costly for the deadline. |
| 14 | Monetization | Referral math ($1.5k-4.5k per close) | Ads, leads, featured homes | README paragraph only | **README paragraph only.** OpenAI bars ads in apps (Branch `08`), and referral fees touch RESPA Section 8. |
| 15 | Commission figure | 2.42-2.69% | (not given) | (not given) | Not used in the build. If quoted in the README, use the low end and cite Redfin's 2.42%. |

## 3. Data

### Source order

| Source | Needs | Role |
|---|---|---|
| Committed demo snapshot, `data/demo-listings.json` | Nothing | **Default.** About 120 synthetic listings in two metros (Austin, SF Peninsula), rent and buy. Coordinates sit in real neighborhoods. Every record carries `source.kind = "demo"`. |
| RentCast `/listings/sale` and `/listings/rental/long-term` | **API key**, free Developer plan, 50 requests a month, overage billed with no hard cap (Branch `02`, unverified) | Optional. `scripts/snapshot-rentcast.ts` writes a snapshot file in the same shape. Records have no photos, no description and no pet or fee fields (Page, schema checked Dec 9). |
| FEMA NFHL point query | Nothing (keyless) | Flood zone. `scripts/enrich-flood.ts` runs once per listing at build time and stores `{zone, as_of}`. A timeout stores `status: "unverified"`. |
| FRED 30-year rate | Free key | Not used. Rate is a constant with a date, editable in the cost tool input. |

Demo listings are synthetic, so "never invent listings" holds only if the label is impossible to miss. Every card and the receipt header show `Demo data, not for sale`. The README says this on its first screen.

Flag for Jordi: the brief says "finds US homes". A grader may read demo data as a miss. A free RentCast key turns on real listings with no code change. This is the single highest-value human step.

### Data shape

```ts
type Tag = "fenced_yard" | "adu" | "in_unit_laundry" | "garage" | "single_story"
         | "pool" | "home_office" | "no_hoa" | "new_roof" | "dog_ok" | "cat_ok";

type Checked<T> =
  | { status: "ok"; value: T; source: string; asOf: string }
  | { status: "unverified"; reason: string }       // lookup failed
  | { status: "not_in_listing" };                  // the feed has no such field

interface Listing {
  id: string; mode: "rent" | "buy";
  address: string; city: string; state: string; zip: string; lat: number; lng: number;
  price: number;                                   // monthly rent, or list price
  beds: number; baths: number; sqft?: number; yearBuilt?: number;
  propertyType: "house" | "condo" | "townhouse" | "apartment";
  hoaMonthly?: number; daysOnMarket: number; lastSeenDate: string;
  tags: Partial<Record<Tag, Checked<true>>>;       // absent tag means unknown, never false
  flood: Checked<{ zone: string; high_risk: boolean }>;
  source: { name: string; kind: "demo" | "rentcast"; url?: string; asOf: string };
}
```

An absent tag is unknown. A hard `must_have` on an unknown tag does not exclude the home. The home stays in the results with a grey "not stated" chip. This matches Branch's rule that an unchecked criterion never hard-filters.

Freshness rule (the HiringCafe signal): hide listings whose `lastSeenDate` is older than 14 days and report the count as `hidden_stale`.

## 4. MCP tools

All four set `readOnlyHint: true`, `destructiveHint: false`, `openWorldHint: false`. Tool descriptions say when to call each tool and when not to. Every tool returns text `content` so non-UI hosts still work.

### `search_homes`

```ts
input {
  mode: "rent" | "buy";
  place: string;                       // "Austin, TX", "Zilker", "78704", "near Caltrain Menlo Park"
  max_price?: number;                  // rent per month, or list price
  max_monthly_cost?: number;           // buy only: payment, tax, insurance, HOA
  beds_min?: number; baths_min?: number; sqft_min?: number;
  property_types?: ("house"|"condo"|"townhouse"|"apartment")[];
  must_have?: Tag[];                   // hard
  nice_to_have?: Tag[];                // soft, affects rank only
  pets?: ("dog"|"cat")[];
  commute?: { to: string; max_minutes: number }[];   // at most 2
  avoid_flood_zone?: boolean;
  other_requests?: string[];           // anything that fits no field above
  sort?: "fit" | "price" | "newest";
  limit?: number;                      // default 6, max 10
  exclude_ids?: string[];              // "show me others"
}
structuredContent {
  view: "results";
  criteria: { ask: string; kind: "hard"|"soft"|"declined"|"unsupported";
              status: "applied"|"approximated"|"unverified"|"declined"|"unsupported";
              note?: string }[];
  homes: { id, address, price, beds, baths, sqft?, lat, lng, daysOnMarket,
           why_match: string[], watch_out: string[],
           monthly?: { total: number; parts: Record<string, number> },
           flood?: string, commute_min?: number[] }[];
  total_matches: number; hidden_stale: number;
  relaxation?: { drop: string; adds: number };   // only when matches are fewer than 3
  data: { kind: "demo"|"rentcast"; asOf: string };
  echo: <the input>;                             // so the model keeps context for "cheaper"
}
_meta { ui: { resourceUri: "ui://homefit/app.html" }, "ui/*": heavy fields for the widget only }
```

- `why_match` and `watch_out` come from templates over checked fields. A line exists only if a field backs it. Example: `Flood zone X, minimal risk (FEMA, checked Dec 9)`.
- `relaxation` drops each hard filter once, counts the matches it gains, and returns the best one. This is the "which constraint to relax" line.
- `other_requests` goes through a small lexicon. Person-based words ("safe", "good neighborhood", "family-friendly", "people like us", religion, ethnicity) get `declined` with one line saying why, plus checkable alternatives. The rest of the search still runs. No crime filter exists. Everything else gets `unsupported` (for example "lots of light").
- Place resolution uses a gazetteer of the demo neighborhoods. An unknown place returns an error result with the list of covered metros, not an empty widget.

### `get_home` `{ id }`
Full record, itemized monthly cost, every check with source and as-of date, link to the source. Renders the detail view. The widget calls it when a card is clicked, so it is visible to both model and app.

### `compare_homes` `{ ids: string[2..4] }`
Side-by-side rows (price, monthly cost, beds, flood, commute, days on market) and a "what you give up" line per home, computed as the criteria where that home loses to the best in the set. Renders the compare view.

### `estimate_monthly_cost` `{ price, down_pct?, rate_pct?, state?, hoa_monthly? }`
Returns principal and interest, tax, insurance, PMI when down is under 20%, HOA, and the assumptions used, each labelled as an estimate. Text only, no widget. The same function fills `monthly` on every buy card.

## 5. Conversation and widget experience

This section decides the grade, so it gets the most care.

**Flow** (from Slides 14, with Page's receipt):
1. User describes their life. The model asks at most one question, and only if `mode` or `place` is missing.
2. `search_homes` returns. The widget opens inline with a receipt row of chips on top, then six cards.
3. The model's reply is two sentences. It names what was applied, what it could not check and the one relaxation. It does not repeat the cards.
4. The user refines ("cheaper", "closer to the park", "no HOA"). The model re-calls with the full echoed criteria changed.
5. The user shortlists ("compare 2 and 4"). The compare view replaces the list.

**Widget (one HTML bundle, three views)**
- **Receipt chips.** Green for applied, amber for approximated, grey for unverified or unsupported, struck-through for declined. Tapping a chip shows the note.
- **Card.** Price, beds and baths, one `why_match` line, one `watch_out` line in amber, days on market, source and checked date. Placeholder tile with property type, no fake photo. A "Compare" toggle and a "View" button.
- **Detail view** replaces the list in place, with a back button. It calls `get_home` and posts `ui/update-model-context` so the model knows which home is open.
- **Compare view.** A table with a "what you give up" row.
- **Fullscreen.** `ui/request-display-mode` expands to list plus SVG pin map. Pin and card highlight each other. Prices sit on the pins.
- **Follow-up buttons** use `ui/message`: "Show cheaper", "Compare selected", "Why was this left out?". Each sends a plain sentence as if the user typed it.
- **Mobile-first.** 71% of Apartments.com renters search on phones (Slides 5). Cards are one column under 480 px and touch targets are 44 px.
- **No-widget hosts** get the same facts as text. Claude, MCPJam and VS Code render the same MCP Apps resource.

**Decline copy** (fixed text, reviewed once): "I don't filter on who lives nearby. I can filter on what's checkable, like flood zone, distance to a park or school, or walkable errands. Searching with those now."

## 6. Hosting and access for testing

| Piece | Choice |
|---|---|
| Runtime | Node 24, TypeScript, `@modelcontextprotocol/sdk` and `@modelcontextprotocol/ext-apps` (versions pinned at install; npm shows 1.32.2 and 2.0.4 today). |
| Transport | Stateless Streamable HTTP at `/mcp`. A new server instance per request, no session store. |
| Widget build | Vite with `vite-plugin-singlefile` produces one HTML string served at `resources/read` with MIME `text/html;profile=mcp-app`. |
| Production | **Vercel Function**, one deployment, no env vars needed in demo mode. Freeze the production URL early. ChatGPT now derives the widget origin from the server URL and the cutover is Dec 15 (Branch `01`, unverified), so pick the final domain before any allowlisting. |
| Dev and fallback | `npm run dev` on port 3000, exposed with `cloudflared tunnel --url http://localhost:3000` (quick tunnel, no account). `cloudflared` is not on the box yet. `npx localtunnel` is the second choice. |
| In ChatGPT | Settings, Connectors, add custom MCP server by URL, no auth. Branch `01` says this is listed for Business and Enterprise/Edu on web, and Plus and Pro reports conflict (unverified). |
| Fallback client | Claude custom connector by URL (works on Free per Branch `01`, unverified) and MCPJam. A recorded Loom of real ChatGPT conversations is the last fallback and is needed anyway. |

## 7. Test plan

**Unit** (`vitest`, no network):
- Filter and rank: each hard filter, soft tags, unknown tag stays in with "not stated", stale listings hidden and counted.
- Receipt: every input field maps to exactly one criterion line with the right status.
- Relaxation: picks the drop with the largest gain, absent when 3 or more match.
- Fair housing: a table of 15 person-based phrases that must be `declined`, and 15 checkable phrases that must not be.
- Monthly cost: known loan examples match a reference calculator to the cent.
- The 28-query bank from Branch `04`, written as input objects (the model's job is simulated), asserting the receipt and the result count.

**Protocol E2E** (real server on a random port, real `Client` from the MCP SDK):
- `tools/list`: four tools, all three annotation hints present and explicit, `_meta.ui.resourceUri` on the three widget tools, no field asking for credentials.
- `tools/call search_homes`: `structuredContent` validates against its schema, `content` text is non-empty, no home id is absent from the fixture.
- `resources/read ui://homefit/app.html`: MIME is `text/html;profile=mcp-app`, body non-empty, no external URLs in it.
- Idempotence: the same call twice returns identical output.

**Widget render** (Playwright, headless Chromium):
- A harness page plays the host. It loads the served widget in an iframe, answers `ui/initialize`, then sends `ui/notifications/tool-result` with a real search result captured from the E2E run.
- Assert: six cards, chip row, one amber watch-out, "Demo data" label, no console errors.
- Click View and assert a `tools/call get_home` message leaves the iframe. Click Compare twice and assert a `ui/message` leaves it. Request fullscreen and assert the pin map shows six pins.
- Screenshots at 390 px and 900 px wide, saved to `docs/screens/` for the README.

**Manual in ChatGPT** (on the final URL): 12 golden prompts (direct, indirect, negative) scored on "tool called when expected". Log results in a table. Change one metadata field at a time and rerun, as Slides 19 advise.

Done means all automated levels green on CI-equivalent `npm test` and one clean ChatGPT or Claude run of the demo script.

## 8. Build order

1. Scaffold, types, fixtures, filter and rank, unit tests. *(Thu morning)*
2. MCP server, tools, E2E test, local tunnel connected to a real client. *(Thu midday)*
3. Widget results view with harness test, then detail, compare, fullscreen. *(Thu afternoon)*
4. Vercel deploy, flood enrichment, 28-query bank, golden prompts. *(Thu night)*
5. Copy polish, README with cuts and measurement plan, screenshots, Loom. *(Fri)*

## 9. What needs the human

| Item | Why | Blocking? |
|---|---|---|
| ChatGPT plan that can add a custom MCP server, and which workspace the reviewer will use | Decides whether the primary path works in ChatGPT | Yes for the live demo |
| Free RentCast key | Turns demo data into real listings. No card confirmed in research *(unverified)*. Overage is billed with no cap, so check the plan before use | No, but raises credibility |
| Vercel account sign-in for the deploy | Hosting | Yes for the hosted URL |
| Optional Mapbox token | Real drive times and tile map in v2 | No |
| Record the Loom | Last-resort evidence | No |

## 10. Cut, and why

Saved searches and alerts (storage, email, write-tool approval). Photos (no licensed free source). Schools (licensing, Branch `03`). Transit routing, Walk Score, crime, noise, wildfire (time, branding rules, fair-housing risk). Embeddings and rerank (no visible gain at 120 listings). Directory submission (review takes weeks). Ads and referrals (policy and RESPA).
