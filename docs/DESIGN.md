# homefit design, v1

Goal: a ChatGPT app that finds US homes (rent or buy) for whatever the user describes, and feels better to use than the portal apps already in ChatGPT. Due Fri Dec 11, 2026. The grader weighs the experience inside ChatGPT most.

This merges three inputs.
- **Page**: the research Page "ChatGPT Home Search App: Take-Home Research".
- **Slides**: the deck "ChatGPT Home Search App Market Research" (24 slides).
- **Branch**: `notes/` on `claude/nifty-carson-fmzo6c` (`SUMMARY.md` plus eight area files).

Facts below carry their origin. Claims I could not open at the source are marked *(unverified)*.

## Decisions fixed by Jordi (Dec 9)

1. **Data**: realistic mock data. No API sign-ups, no keys.
2. **Hosting**: the MCP server deploys to Jordi's Vercel Hobby account through the Vercel connector, free tier only.
3. **Testing**: no ChatGPT testing tonight. Use MCP Inspector and a local widget harness. ChatGPT and Claude runs come later, if at all.
4. **Build tool**: the code is written in claude.ai/code in the box browser, already signed in. No `claude` CLI login.

These override anything below that says otherwise.

## Widget correction (Dec 10, after pass 1)

Pass 1 shipped the legacy Apps SDK shape (`text/html+skybridge`, `openai/outputTemplate`, reading `window.openai.toolOutput`). Newer research on OpenAI's current docs, where Apps are now Plugins built on MCP Apps, puts the widget back on the MCP Apps standard this design already preferred:

1. **Resource.** The widget is an MCP Apps resource with MIME `text/html;profile=mcp-app`. Tools point at it with `_meta.ui.resourceUri`, not `openai/outputTemplate`.
2. **Packages.** `@modelcontextprotocol/ext-apps@^1.7.5`, `@modelcontextprotocol/sdk@^1.32` and **zod 3**. ext-apps 2.x needs the split SDK packages and zod 4, so stay on 1.x. This replaces the "2.0.4" in section 6.
3. **Bridge.** The widget reads tool results through the ext-apps `App` client (`ui/notifications/tool-result`). It acts through `tools/call`, `ui/message`, `ui/request-display-mode` and `ui/update-model-context`. `window.openai` is legacy and used only as a fallback when no MCP Apps host answers.
4. **Display mode.** `preferredDisplayMode: "inline"` goes on the resource's `_meta.ui`, so results open inline, not fullscreen. The ext-apps 1.7.5 spec types do not list this key, and I could not open OpenAI's reference from the build box to confirm where ChatGPT reads it. Check it before the first ChatGPT run *(unverified)*.
5. **Map and CSP.** The map stays a tile-free SVG, so `_meta.ui.csp` lists no external domains.
6. **Build.** esbuild bundles the widget script, with the `App` client, into the single HTML file. Vite is not needed (see section 6).

## 1. Summary

1. One product promise: **every criterion accounted for**. Each search returns a receipt that marks each ask as applied, approximated, unverified or declined. Each card says why it fits and what to watch out for.
2. Four tools, all read-only and login-free: `search_homes`, `get_home`, `compare_homes`, `estimate_monthly_cost`.
3. One widget resource with three views (results, detail, compare). The search tool renders the widget itself, so a search is one tool call, not two.
4. Results show inline as a short price-pin map over a card list. Fullscreen makes the map tall and puts it beside the list.
5. Listings come from a committed mock snapshot behind a `ListingSource` interface. No account or key is needed. A RentCast adapter can plug into the same interface later. Mock data is labelled as demo on every card.
6. Checks that run without keys: itemized monthly cost, FEMA flood zone (queried once at build, cached), distance-based commute estimate.
7. No server-side LLM, database or embeddings. ChatGPT parses the request into the tool schema, and the server filters, ranks and explains with plain code.
8. Hosted as a Vercel Function at `/mcp` on Jordi's Hobby plan (stateless Streamable HTTP). Local runs use MCP Inspector.
9. Tests run at four levels: unit tests, a real MCP client against the running server, MCP Inspector for hands-on checks, and a Playwright render of the widget in a local host harness.
10. Cut on purpose: saved searches and alerts, photos, schools, transit, crime, directory submission, ads, referral revenue.

## 2. Where the inputs disagree

| # | Topic | Page | Slides | Branch | Choice and why |
|---|---|---|---|---|---|
| 1 | Realtor.com has a ChatGPT app? | Yes | **No** (slide 9) | Yes (Mar 2026) | **Yes.** Realtor.com's press release is dated Mar 30, 2026, and HousingWire and Inman covered it (web search, Dec 9). The slide is wrong. Zillow, Redfin, Realtor.com and Apartments.com are all in ChatGPT, and each routes users back to its own site. |
| 2 | Listing source | RentCast schema, MVP | RentCast, ATTOM, MLS via RESO later | RentCast snapshot of 4-6 metros | **Mock snapshot, per Jordi's decision.** RentCast stays a later option. No keyless US listings API exists. Scraper APIs break terms and MLS feeds take weeks (Branch `02`). Demo data needs no key and cannot run out of quota. See section 3. |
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
| Committed mock snapshot, `data/demo-listings.json` | Nothing | **The only source in v1.** About 120 realistic synthetic listings in two metros (Austin, SF Peninsula), rent and buy. Prices, sizes and days on market follow market ranges. Coordinates sit in real neighborhoods. Every record carries `source.kind = "demo"`. A generator script with a fixed seed makes the file, so it can be rebuilt. |
| RentCast `/listings/sale` and `/listings/rental/long-term` | **API key**, free plan, 50 requests a month, overage billed with no hard cap (Branch `02`, unverified) | **Out of scope for v1** (no sign-ups). The `ListingSource` interface keeps the door open. Records have no photos, no description and no pet or fee fields (Page, schema checked Dec 9). |
| FEMA NFHL point query | Nothing (keyless) | Optional, build time only. `scripts/enrich-flood.ts` queries each mock coordinate once and stores `{zone, as_of}`. If it fails or the box has no network, the generator assigns a zone from a small table and marks it `source: "mock"`, so the demo never claims a FEMA check it did not run. |
| FRED 30-year rate | Free key | Not used. Rate is a constant with a date, editable in the cost tool input. |

Demo listings are synthetic, so "never invent listings" holds only if the label is impossible to miss. Every card and the receipt header show `Demo data, not for sale`. The README says this on its first screen.

Risk, accepted by Jordi: the brief says "finds US homes", and a grader may read mock data as a miss. The README states the choice and the tradeoff on its first screen, and shows the `ListingSource` seam where a licensed feed plugs in.

Where the data goes after this: [`REAL-DATA-PLAN.md`](REAL-DATA-PLAN.md), a first-party pipeline built from county parcel records and property-management feeds, with the MLS for sale listings.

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

An absent tag is unknown. A hard `must_have` on an unknown tag does not exclude the home. The home stays in the results with a grey "not stated" chip. This matches Branch's rule that an unchecked criterion never hard-filters. The exception is `must_have_strict: true`, which the user asks for ("only show homes that confirm it", or the widget's "not stated" chip): then an unknown must-have or pet tag excludes the home, and the receipt says "confirmed only".

Freshness rule (the HiringCafe signal): hide listings whose `lastSeenDate` is older than 14 days and report the count as `hidden_stale`. `days_on_market_min` is a different question (how long a home has been for sale, which a buyer uses as a negotiation signal), so it never un-hides a stale listing: the freshness cut runs first.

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
  year_built_min?: number;             // built in or after this year; an unknown year stays in
  days_on_market_min?: number;         // listed at least this many days (a negotiation signal)
  property_types?: ("house"|"condo"|"townhouse"|"apartment")[];
  must_have?: Tag[];                   // hard
  must_have_strict?: boolean;          // default false: unknown must_have/pets tags exclude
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
  // The next three only when fewer than 3 match:
  relaxation?: { drop: string; field: string; also?: { drop: string; field: string };
                 adds: number; args: <the input, minus the dropped criteria> };
  nearby?: { place: string; label: string; matches: number; args: <the input, place changed> };
  near_misses: (<home card> & { misses: { field: string; label: string }[] })[];  // 0-3, never matches
  data: { kind: "demo"|"rentcast"; asOf: string };
  echo: <the input>;                             // so the model keeps context for "cheaper"
}
_meta { ui: { resourceUri: "ui://homefit/app.html" }, "ui/*": heavy fields for the widget only }
```

- `why_match` and `watch_out` come from templates over checked fields. A line exists only if a field backs it. Example: `Flood zone X, minimal risk (FEMA, checked Dec 9)`.
- No search ends in a dead end. When 0-2 homes match, the result carries up to three ways forward, each only when the data backs it:
  - `relaxation` drops each hard filter once, counts the matches it gains, and returns the best one. If no single drop adds a home, it tries every pair and returns the best pair, with the second filter in `also` ("drop 3+ beds and the Stanford limit: adds 2"). `args` is the search with those criteria removed, ready to re-run. Absent when no drop of one or two filters adds a home.
  - `near_misses`: up to 3 homes from the same place that fail one or two hard filters, fewest misses first, then the smallest total shortfall (price and commute by how far over in tenths of the limit, beds by the count short, a confirmed missing must-have as one step). Each names exactly what it misses, with numbers: "2 bd (you asked 3+)", "$1.18M, $80K over", "~28 min to Stanford (limit 25)", "Listing says no garage". They are never in `homes` or `total_matches`. Homes already shown (`exclude_ids`), stale homes and homes failing three or more filters are left out.
  - `nearby`: the nearest covered neighborhood within 15 km of the searched place, not already inside it, where the same search has more matches than here, e.g. "Menlo Park, CA has 2 that fit the same search". Absent when no such area exists, or when the place is a whole metro.
- The text output adds the pair drop, the nearby line, and the near misses under "Not matches, closest:", one line each with their misses.
- Unknown top-level arguments (a nested `criteria` object, `yard` for `fenced_yard`) are not rejected and not dropped silently. Each gets a receipt line with status `unsupported`, field `unknown:<key>`, and a note saying it was not applied, with a hint where one fits. The text output lists them as "Ignored, not search_homes fields". `echo` and the suggested `args` carry only known fields.
- `other_requests` goes through a small lexicon. Person-based words ("safe", "good neighborhood", "family-friendly", "people like us", religion, ethnicity) get `declined` with one line saying why, plus checkable alternatives. The rest of the search still runs. No crime filter exists. Everything else gets `unsupported` (for example "lots of light").
- Place resolution uses a gazetteer of the demo neighborhoods. An unknown place returns an error result with the list of covered metros, not an empty widget.

### `get_home` `{ id }`
Full record, itemized monthly cost, every check with source and as-of date, link to the source. Renders the detail view. The widget calls it when a card is clicked, so it is visible to both model and app.

### `compare_homes` `{ ids: string[2..4], commute_to?, criteria? }`
Helps the user choose between the homes. `criteria` is the `echo` from the search the homes came from; the widget's "Compare top N" and "Compare selected" pass it.

Per home:
- **Verdict.** One line, such as "Best for lowest monthly cost: $1,600/mo", "Best for the shortest commute to Downtown Austin: ~7 min drive" or "Best for space: 3 bd, 1,770 sq ft". A verdict names a point where the home is strictly ahead of every other home in the set, and shows the number. A tie or a missing value (such as unstated square footage) names no one. Points the search asked about come first (commute limits, then price or monthly cap, then beds or size, then must-haves, pets and nice-to-haves, then flood), then a fixed default order. Each home takes the first point it leads on. Each point has one leader, so no two homes share a verdict. A home that leads on nothing gets "No clear edge here: 2 bd, $2,375/mo" instead of a made-up "best". If the search named pets, no verdict mentions another kind of pet. Code: `src/core/verdict.ts`.
- **Monthly cost.** The same estimate as `estimate_monthly_cost` at 20% down (rent as listed for rentals), with its parts.
- **Commute.** Estimated drive minutes to `commute_to` and to each commute limit in `criteria`, deduped by place.
- **Why-matched chips** (with `criteria` only). The same chips as the home's result card, built by the same code. If the home fails a criterion, its chip is left out and the criterion is listed under `misses`, so no chip claims a match the data doesn't show.
- **What you give up.** The rows where this home loses to the best in the set.

Below the homes, side-by-side rows (price, monthly cost, beds, baths, sq ft, flood, a drive row per place, days on market) with the best value marked. The text output gives one line per home (verdict, monthly cost, drive times, chips, misses, gives up) and then the rows, so hosts without the widget get the same decision. Renders the compare view.

### `estimate_monthly_cost` `{ price, down_pct?, rate_pct?, state?, hoa_monthly? }`
Returns principal and interest, tax, insurance, PMI when down is under 20%, HOA, and the assumptions used, each labelled as an estimate. Text only, no widget. The same function fills `monthly` on every buy card.

## 5. Conversation and widget experience

This section decides the grade, so it gets the most care.

**Flow** (from Slides 14, with Page's receipt):
1. User describes their life. The model asks at most one question, and only if `mode` or `place` is missing.
2. `search_homes` returns. The widget opens inline with a receipt row of chips on top, then six cards.
3. The model's reply is two sentences. It names what was applied, what it could not check and the one relaxation. It does not repeat the cards.
4. The user refines ("cheaper", "closer to the park", "no HOA"). The model re-calls with the full echoed criteria changed.
5. The user shortlists ("compare 2 and 4", or "Compare top 3" in the widget). The compare view replaces the list, with a verdict per home and next steps.

**Widget (one HTML bundle, three views)**
- **Receipt chips.** Green for applied, amber for approximated, grey for unverified or unsupported, struck-through for declined. Tapping a chip shows the note.
- **Card.** Price, beds and baths, one `why_match` line, one `watch_out` line in amber, days on market, source and checked date. Placeholder tile with property type, no fake photo. A "Compare" toggle and a "View" button.
- **Detail view** replaces the list in place, with a back button. It calls `get_home` and posts `ui/update-model-context` so the model knows which home is open.
- **Compare view.** One column per home, numbered #1 to #4: address, verdict, monthly cost, drive times, the card's why-matched chips (not tappable here), misses, what it gives up and the demo label. Columns sit side by side on wide screens and stack under about 480 px; text wraps and nothing is clipped. The side-by-side rows follow as a table headed #1, #2, … that scrolls sideways inside its own box when narrow. Ticking Compare on a card says what happens next on that card: "Pick one more to compare" after the first, then a "Compare these N" button on the card just ticked, since the bar can sit a long scroll below. The bar repeats the count and offers Clear, and after 4 picks, the most `compare_homes` takes, the other boxes are disabled. "Compare top N" and "Compare selected" call `compare_homes` over `tools/call` with the search's `echo` as `criteria`. Once the result is back they post `ui/update-model-context` with its text summary and `{ compare: ids }`, or say the compare failed. A host that can't call tools gets the request as a chat message instead.
- **Compare follow-ups** use `ui/message`, styled like the results row: "Tour-ready checklist for #1" sends "Make a tour-ready checklist for <address> (<id>): what to check in person and what to ask before applying." (before making an offer, for a sale), plus any criteria the listing doesn't confirm. "Show more like #2" sends "Show more homes like <address> (<id>): <beds> <type> in <neighborhood>, <city>, <monthly>/mo, with <up to two confirmed features>."
- **Pin map.** One tile-free SVG, drawn from each home's lat/lng into a box the caller sizes, so the inline and fullscreen maps share the projection and the overlap pass. Inline it is 140-180 px tall and sits over the cards; `ui/request-display-mode` expands it to a tall map beside the list. A short price sits on each pin, pin and card highlight each other by pointer, tap and keyboard, and each pin is a focusable button named "<address>, <price>". A pin moved off its spot keeps a dot and a line back to it. Each checked commute limit gets a dashed anchor mark from `commute_anchors`. The map hides itself when nothing matched or no home has coordinates.
- **Follow-up buttons** use `ui/message`: "Show cheaper", "Why was this left out?". Each sends a plain sentence as if the user typed it. "Compare top N" and "Compare selected" open the compare view directly (see above).
- **Relax and nearby buttons** ("Drop the “2+ beds” filter", "Drop 3+ beds and the Stanford limit", "Search Menlo Park (2 fit)") re-run `search_homes` over `tools/call` with the result's `args`, replace the list with the new result, and then post `ui/update-model-context` with the tool's text summary and `{ total_matches, shown, criteria }`, so the model's next turn sees the new result, not the one it got from its own call. If the re-run fails, the context says so and the old list stays. A host that can't call tools gets a plain sentence as `ui/message` instead.
- **Close, but not a match.** When the result has near misses, a section with that title sits under the cards, or in place of the empty state when nothing matches. Each near miss is a dashed, flat card with no Compare box, and each miss is a red "✗" chip with the numbers. With no matches, the compare and map bar is hidden. Readable at 400 px: one column, chips wrap.
- **Mobile-first.** 71% of Apartments.com renters search on phones (Slides 5). Cards are one column under 480 px and touch targets are 44 px.
- **No-widget hosts** get the same facts as text. Claude, MCPJam and VS Code render the same MCP Apps resource.

**Decline copy** (fixed text, reviewed once): "I don't filter on who lives nearby. I can check flood zone, drive time to a place you name, or features like a fenced yard. Want me to add any of those?" It offers only filters `search_homes` has and never says they were applied, because a declined ask applies nothing in its place.

## 6. Hosting and access for testing

| Piece | Choice |
|---|---|
| Runtime | Node 24, TypeScript, built in claude.ai/code, `@modelcontextprotocol/sdk` and `@modelcontextprotocol/ext-apps` (sdk ^1.32 and ext-apps ^1.7.5 with zod 3; see the widget correction above). |
| Transport | Stateless Streamable HTTP at `/mcp`. A new server instance per request, no session store. |
| Widget build | esbuild bundles `src/widget/main.ts` into one HTML string, served at `resources/read` with MIME `text/html;profile=mcp-app`. |
| Production | **Vercel Function** on Jordi's Hobby plan, deployed through the Vercel connector, free tier only. One deployment, no env vars. Keep the bundle small and the response fast, because Hobby limits function duration and size (check current limits before deploy, unverified). Freeze the production URL early. ChatGPT now derives the widget origin from the server URL and the cutover is Dec 15 (Branch `01`, unverified), so pick the final domain before any allowlisting. |
| Local testing | `npm run dev` on port 3000, then **MCP Inspector** (`npx @modelcontextprotocol/inspector`) pointed at `http://localhost:3000/mcp`. The widget harness (section 7) renders the UI. No tunnel is needed. |
| In ChatGPT (later, not tonight) | Settings, Connectors, add custom MCP server by URL, no auth. Branch `01` says this is listed for Business and Enterprise/Edu on web, and Plus and Pro reports conflict (unverified). A quick tunnel (`cloudflared tunnel --url http://localhost:3000`) is the fallback if the Vercel URL is not ready. |
| Other clients (later) | Claude custom connector by URL (works on Free per Branch `01`, unverified) and MCPJam render the same MCP Apps resource. |

## 7. Test plan

**Unit** (`vitest`, no network):
- Filter and rank: each hard filter, soft tags, unknown tag stays in with "not stated", stale listings hidden and counted.
- Receipt: every input field maps to exactly one criterion line with the right status.
- Relaxation: picks the drop with the largest gain, falls back to the best pair of drops when no single drop helps, absent when 3 or more match or when no drop of one or two filters helps.
- Near misses: the exact San Mateo and Palo Alto queries return 1-3 near misses with the right miss text and no match counted; at most two misses each, closest first; a nearby area appears only when it really has matches; unknown keys land in the receipt.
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
- Near misses: the San Mateo search shows "Close, but not a match" in place of the empty state, with each miss as a chip on a dashed card. The two-filter drop and the nearby-area buttons send the exact `tools/call search_homes` arguments, or the exact `ui/message` when the host can't call tools. Readable at 400 px (`docs/screens/near-misses-400.png`).

**MCP Inspector** (local, this is the hands-on check tonight): connect to `/mcp`, list tools, run the 28-query bank inputs by hand for a sample of 6, and read the raw `structuredContent` and `_meta`.

**Later, if a ChatGPT or Claude workspace is available:** 12 golden prompts (direct, indirect, negative) scored on "tool called when expected". Log results in a table. Change one metadata field at a time and rerun, as Slides 19 advise. This is not a gate for the first submission, and the README says it was not run.

**Added after this plan was written** (passes 10 to 18; the README's test table summarizes these three levels):
- Unit: commute estimates against six real city pairs (`commute.test.ts`), the one telemetry line per call including a guard that no input text reaches it (`telemetry.test.ts`), the RentCast mapping and its call cap (`rentcast.test.ts`), and a check that the committed demo data and widget bundle match their generators (`generated.test.ts`).
- Integration: `/health` on the local server and through `api/health.ts`, and a real tool call writing exactly one log line to stdout.
- Widget: the `ui/initialize` handshake, inline first render and frame sizing, the inline price-pin map as well as the fullscreen one (price labels, pin-to-card highlighting from pointer and keyboard, the commute anchor), `ui/update-model-context`, compare over `ui/message`, the `window.openai` legacy fallback, and `conversation.test.ts`, a five-turn conversation (search, strict re-run, cheaper, compare, tour checklist) that checks the criteria carry over.

Done means `npm test` is green at all automated levels and an Inspector run of the demo script matches the widget harness output. The widget's behavior inside real ChatGPT stays unverified until someone runs it there.

## 8. Build order

1. Scaffold, types, mock-data generator, filter and rank, unit tests. *(Thu morning)*
2. MCP server, tools, protocol E2E test, Inspector check. *(Thu midday)*
3. Widget results view with harness test, then detail, compare, fullscreen. *(Thu afternoon)*
4. Vercel Hobby deploy, 28-query bank, harness screenshots. *(Thu night)*
5. Copy polish, README with cuts, measurement plan and the "not run in ChatGPT" note, Loom if a ChatGPT workspace is available. *(Fri)*

## 9. What needs the human

| Item | Why | Blocking? |
|---|---|---|
| Approve the Vercel deploy on the Hobby account | Hosting, free tier | Yes for the hosted URL |
| A ChatGPT plan or workspace that can add a custom MCP server | Only for a real ChatGPT run, which is out of scope tonight | No for the build, yes for claiming ChatGPT behavior |
| Record the Loom | Needs a real client run | No |
| Optional RentCast key or Mapbox token | Real listings, real drive times | No. Out of scope per decisions |

## 10. Cut, and why

Saved searches and alerts (storage, email, write-tool approval). Photos (no licensed free source). Schools (licensing, Branch `03`). Transit routing, Walk Score, crime, noise, wildfire (time, branding rules, fair-housing risk). Embeddings and rerank (no visible gain at 120 listings). Directory submission (review takes weeks). Ads and referrals (policy and RESPA).
