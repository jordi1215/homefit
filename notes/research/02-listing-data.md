# US listing data sources and licensing

**Bottom line:**
- **Use RentCast as the only live source.** It is the one licensed, instant-key, nationwide API that covers both for-sale and for-rent listings on a free tier. It also has the "honest data" fields Ali cares about: `daysOnMarket`, `lastSeenDate`, `removedDate`, `history`, HOA fee, and listing brokerage.
- **Plan for no photos and no description text from RentCast.** Photos are almost certainly missing, and the description probably is too. This kills "LLM extracts 'new roof 2022' from the description" for live data. Use Google Street View Static imagery as the card image, and say plainly in the README why the listing photos are absent.
- **Pre-fetch, don't call live.** The free plan gives 50 requests a month, but each request returns up to 500 listings, so about 20 calls can seed roughly 10k listings across a handful of metros. Serve searches from that snapshot, refresh it once before Ali tests, and show "RentCast · checked <date>" on every card. If the budget matters more than about $74, buy one month of the paid tier as insurance.
- **Don't use MLS feeds (Bridge, Trestle, MLS Grid, Spark, Repliers live, SimplyRETS live).** Each needs a broker or MLS approval that takes days to weeks, and several MLSs now ban AI use of their data outright. Don't use RapidAPI "Zillow/Realtor" APIs either: they are scrapers with no license, which contradicts HiringCafe's "straight from the source" stance.
- **Fallback if RentCast fails during Ali's test:** keep serving the cached snapshot, label it with its real age, and never fall back to fake data silently.

## Questions this answers
1. Which US for-sale and for-rent listing sources can a solo developer use legally this week, and at what cost and speed?
2. Which of them return photos, description text, DOM, price history, HOA, year built, lot size, lat/long, status and list date?
3. How can every carousel card have an image, legally?
4. What do the IDX/MLS rules, NAR's 2025 policy changes, MLS AI clauses and Zillow's listing-standards fight mean for a third-party ChatGPT app?
5. What can we honestly claim about freshness?
6. What are the primary source, the caching plan and the fallback?

## Findings

### 1. RentCast (the recommended source)
**Access and cost**
- **[sourced]** The free Developer plan includes 50 requests a month to any endpoint, with "a small overage fee" beyond that ([billing docs](https://developers.rentcast.io/reference/billing-and-pricing), search snippet).
- **[sourced]** The free plan isn't charged at activation, but RentCast does **not** support hard caps or automatic blocking at the plan limit, so overage is billed ([billing docs](https://developers.rentcast.io/reference/billing-and-pricing), search snippet).
- **[sourced]** Third-party listings quote $0.20 per overage request on the free plan, and $74/mo for 1,000 requests on the paid "Foundation" tier ([apis.io RealtyMole plans](https://apis.io/plans/realtymole/realtymole-plans-pricing/), search snippet). These are not official figures.
- **[sourced]** The rate limit is 20 requests per second per key on every plan ([rate limits](https://developers.rentcast.io/reference/rate-limits), search snippet).
- **[sourced]** Realty Mole is now RentCast, which publishes a migration guide ([migration guide](https://developers.rentcast.io/reference/realty-mole-migration-guide), search-result title).

**Endpoints and paging**
- **[sourced]** The endpoints are `/listings/sale` and `/listings/rental/long-term`, plus lookup by ID ([property listings](https://developers.rentcast.io/reference/property-listings), [sale listing by id](https://developers.rentcast.io/reference/sale-listing-by-id), search snippets).
- **[sourced]** A response returns up to 500 listings, paged with `limit` and `offset` ([property listings](https://developers.rentcast.io/reference/property-listings), [pagination](https://developers.rentcast.io/reference/pagination), search snippets).
- **[sourced]** You can filter by status (active or inactive) and property type, and search by circular radius ([2023-01 changelog](https://developers.rentcast.io/changelog/api-release-2023-01), [property listings](https://developers.rentcast.io/reference/property-listings), search snippets).

**Fields**
- **[sourced]** Confirmed fields:
  - `status`, `price`, `listingType` (Standard, New Construction, Foreclosure, Short Sale)
  - `listedDate`, `removedDate`, `lastSeenDate`, `daysOnMarket`
  - `hoa.fee` (monthly), `yearBuilt`, `lotSize`
  - `listingAgent`, `listingOffice` (name, phone, email, website), `mlsName`, `mlsNumber`
  - `history` keyed by date, with event, price and DOM

  Sources: [listings schema](https://developers.rentcast.io/reference/property-listings-schema), [2024-09 changelog](https://developers.rentcast.io/changelog/api-release-2024-09), search snippets.
- **[inference]** Lat/long, beds, baths, square footage and address are standard on RentCast records. Confirm them with one real call.
- **[inference]** Price cuts aren't a field, but they can be derived from `history`: compare successive listing-event prices.
- **Photos: [sourced]** No RentCast page I saw mentions a photo field. Its marketing list of listing attributes (price, status, DOM, MLS number, agent) leaves photos out ([rentcast.io/api](https://www.rentcast.io/api), search snippet).
- **[sourced]** A third-party project says RentCast returns no photos because of MLS photo licensing ([Price-the-Property on GitHub](https://github.com/adthocro123/Price-the-Property), search snippet).
- **[sourced]** On BiggerPockets, a RentCast representative said an MLS license is "your only real option for listing images," and named Street View Static and Places photos as fallbacks some clients use ([BiggerPockets](https://www.biggerpockets.com/posts/7333432), search snippet).
- **[inference]** Treat photos as **absent**.
- **Description text: [inference]** No schema snippet shows a `description` or `remarks` field. Assume it is absent until one test call says otherwise. This matters: the "AI-extracted filters from description" feature can't run on RentCast data. It can only run on structured fields.

**Sourcing and freshness**
- **[sourced]** RentCast says its listings come from public sources (online feeds, records, directories) and "not directly from the MLS," with "comparable coverage" ([property listings](https://developers.rentcast.io/reference/property-listings), search snippet).
- **[sourced]** RentCast says it processes more than 500k record and listing updates a day, with data served "without delays or caching" ([docs home](https://developers.rentcast.io), search snippet). It publishes no per-listing latency figure and no SLA.
- **[sourced]** A third-party review reports RentCast coverage *targets* of at least 96% for residential property types across all 50 states, and notes that listing coverage varies by market ([search summary](https://www.positioniseverything.net/best-real-estate-apis-for-developers-in-2026/), search snippet).

**Terms**
- **[sourced]** RentCast lets customers use its data for any use case its Terms of Use don't specifically prohibit ([docs home](https://developers.rentcast.io), search snippet).
- **[sourced]** DealCheck, a licensee, describes the terms as allowing commercial use, storing data on your systems, and displaying it to end users ([DealCheck help](https://help.dealcheck.io/en/articles/8632537-property-data-api-by-rentcast), search snippet).
- **[inference]** Caching and display look permitted. Bulk redistribution, meaning re-exposing the raw dataset, is the likely line. Showing a handful of results in ChatGPT is display, not redistribution. I could not read the ToS itself (see Limits).

### 2. Other candidates

| Source | Legal basis | Cost / free tier | Time to live data | Photos | Description | DOM / history | HOA / yr built / lot | Rent + sale | Verdict |
|---|---|---|---|---|---|---|---|---|---|
| **RentCast** | Own license, public sources | 50 req/mo free; ~$74/mo for 1k (3rd-party) | **Minutes** | No [inference] | Likely no [inference] | Yes | Yes | **Both** | **Primary** |
| **SimplyRETS** | MLS IDX/VOW feed | Demo free (<1k req/day); paid plans ~$99/mo+ | Demo instant; live needs MLS approval | Unconfirmed in demo | Yes (fake "trial" remarks) | MLS fields | Yes | Both (MLS) | Dev sandbox only: **fake listings** |
| **Repliers** | MLS feeds | Subscription from ~$199/mo (3rd-party); sandbox and sample data free | Sandbox instant; live needs MLS approval | Yes (own CDN, 3rd-party claim) | Yes | Yes | Yes | Both | Good later; sample data is simulated |
| **Spark API (FBS)** | MLS IDX key | $50/mo per MLS plus agreement | Test key in ~1 business day; live needs MLS admin approval | Yes (URIs) | Yes | Yes | Yes | Per MLS | Too slow |
| **MLS Grid** | Master Data License Agreement plus each MLS | Fees set per MLS (e.g. $250/mo, $1,000 setup) | Weeks | Yes | Yes | Yes | Yes | Per MLS | Too slow |
| **Bridge (Zillow)** | MLS approval per dataset | Not public | Weeks; reportedly bars paywalled or registration-walled products | Yes | Yes | Yes | Yes | Per MLS | Too slow |
| **Trestle (Cotality)** | Broker plus MLS approval | Not public | Weeks | Yes | Yes | Yes | Yes | Per MLS | Too slow; new Trestle MCP is MLS-gated |
| **ATTOM** | Own license | 30-day trial; custom quote | Instant trial key | Not confirmed | No | Sales history yes | Yes | Mostly property records | Enrichment, not listings |
| **Estated** | ATTOM-owned | Legacy | Not sold to new customers | No | No | Sales history | Yes | No | Skip |
| **Datafiniti** | Aggregated web listings | 2-week, 1k-record trial (3rd-party); quote | Days | Unconfirmed | Possibly | Partial | Partial | Both | Provenance unclear; skip |
| **HomeJunction** | MLS (200+ markets, daily refresh) | Contact sales | Days to weeks | Likely | Likely | Yes | Yes | Per MLS | Skip |
| **Realtor.com / Move** | No public listings API | — | Partner-only | — | — | — | — | — | Not available |
| **RapidAPI "Realty in US" / "Zillow" / "US Real Estate"** | **None:** unofficial wrappers of the portals | Free tiers | Instant | Yes (scraped) | Yes | Yes | Yes | Both | **Avoid** |
| **HUD FMR / Census ACS** | Public domain | Free key | Instant | — | — | — | — | Context only | Use for "typical rent here" context |

Sources for the table rows:
- **SimplyRETS:**
  - **[sourced]** The demo credentials are `simplyrets`/`simplyrets`, and use must stay under 1,000 requests a day ([docs](https://docs.simplyrets.com/), [plugin readme](https://cdn.jsdelivr.net/wp/simply-rets/trunk/readme.txt), search snippets).
  - **[sourced]** The demo listings are "*not* real properties" ([plugin readme](https://cdn.jsdelivr.net/wp/simply-rets/trunk/readme.txt), search snippet).
  - **[sourced]** The Premium plan is $99/mo ([simplyrets.com](https://simplyrets.com/), search snippet).
- **Repliers:**
  - **[sourced]** A sandbox and real-data trial are available, "subject to MLS® agreement terms," and the sample data is simulated ([repliers.com](https://repliers.com/), [help](https://help.repliers.com/en/article/accessing-our-sample-data-for-prototyping-purposes-14ddh9z/), search snippets).
  - **[sourced]** Repliers ships an open-source MCP server ([Repliers MCP](https://repliers.com/repliers-mcp-server/), search snippet).
- **Spark:** **[sourced]** Test access arrives within about one business day. Live data is $50/mo per MLS and needs MLS admin approval by email. IDX keys are limited to 1,500 requests per 5 minutes ([set up access](https://sparkplatform.com/docs/overview/set_up_access), [FAQ](https://sparkplatform.com/docs/overview/faq), search snippets).
- **MLS Grid:** **[sourced]** Access requires the Master Data License Agreement, a subscription matching the intended use, and approval from each MLS. Fees are collected per MLS ([Data Consumer Access Guide](https://static1.squarespace.com/static/5908cde79f745622b6a59828/t/63f7ada7f4f1c0094ba25d4d/1677176235010/MLS+Grid+-+Data+Consumer+Access+Guide.pdf), [Canopy MLS](https://go.canopymls.com/data), search snippets).
- **Bridge:**
  - **[sourced]** You request datasets and agree to Zillow's data terms; MLS approval is required ([Zillow developers](https://www.zillowgroup.com/developers/api/rentals/reviews-api), search snippet).
  - **[sourced]** One anecdote says Bridge won't serve products that "live behind a registration wall, or are a part of a paid service" ([BiggerPockets](https://biggerpockets.com/forums/80/topics/857973-zillow-discontinuing-free-zillow-data-api-for-saas-products), search snippet).
- **Trestle:**
  - **[sourced]** Access requires approval from your broker and from each data provider, depending on IDX, VOW or back-office use ([Cotality Trestle](https://www.cotality.com/products/trestle), search snippet).
  - **[sourced]** Trestle MCP launched on Oct 19, 2026 ([Cotality](https://www.cotality.com/resources/cotality-launches-trestle-mcp-connecting-ai-to-trusted-governed-mls-data), search snippet).
- **ATTOM:**
  - **[sourced]** The 30-day trial key is instant. Pricing is custom ([ATTOM FAQ](https://support.attomdata.com/articles/3279938807-frequently-asked-questions), search snippet).
  - **[sourced]** Estated is no longer marketed to new customers ([ATTOM help](https://cloud-help.attomdata.com/article/661-is-estated-api-being-replaced), search snippet).
- **Datafiniti:** **[sourced]** The trial covers 1k records and pricing isn't published ([fitgap](https://us.fitgap.com/products/datafiniti), [datarade](https://datarade.ai/data-providers/datafiniti/profile), search snippets).
- **HomeJunction:** **[sourced]** It covers 200+ markets in 46 states, refreshed daily, and pricing comes through sales ([homejunction.com](https://www.homejunction.com/?p=9601), search snippet).
- **Realtor.com:** **[sourced]** There is no first-party public listings API; access goes through MLS or ListHub agreements ([API Evangelist profile](https://providers.apievangelist.com/providers/realtor-com/), search snippet).
- **HUD and Census:**
  - **[sourced]** HUD's Fair Market Rents API needs a free token. FMRs are 40th-percentile gross rents ([HUD FMR](https://www.huduser.gov/portal/datasets/fmr.html), search snippet).
  - **[sourced]** Realtor.com publishes free monthly inventory files at ZIP, county and metro level, with attribution required ([FRED note](https://news.research.stlouisfed.org/2020/03/fred-adds-realtor-com-housing-inventory-core-metrics/), search snippet).

**Why to avoid the RapidAPI "Zillow/Realtor" APIs**
- **[sourced]** "Realty in US" by apidojo is an unofficial Realtor.com wrapper; Realtor.com has no official public API ([RapidAPI apidojo](https://rapidapi.com/apidojo/api/realtor/details), [Rapid Developers guide](https://rapidevelopers.com/bolt-ai-integrations/realtor-com), search snippets).
- **[sourced]** Zillow's Terms of Use prohibit automated queries, scraping and crawlers ([ConductAtlas summary of Zillow ToU](https://conductatlas.com/platform/zillow/zillow-terms-of-use/prohibition-on-automated-data-collection-and-scraping/), search snippet).
- **[sourced]** Listing photos are copyrighted, and statutory damages start at $750 per work ([RISMedia, Sep 2026](https://www.rismedia.com/2026/09/03/how-ai-tools-are-exposing-mls-data-and-your-brokerage-to-risk/), search snippet).
- **[inference]** A reseller can't pass on a license it never had. Every scraped photo shown in the demo would be a potential infringement. Using one would also directly contradict HiringCafe's "straight from the source" pitch. Ali would spot it.

**Public open datasets of listings**
- **[inference]** No legal, current, open US listing-level dataset exists. The open sources are aggregates: Realtor.com and Zillow research files, Redfin's data center, FRED, Census and HUD. They are useful for "is this price typical here?" context, not as listings.

### 3. The photo problem
- **[sourced]** The UI guidelines require an image on every carousel item (summarized in [ANALYSIS.md](../ANALYSIS.md), citing [UI guidelines](https://developers.openai.com/plugins/concepts/ui-guidelines)).
- **[inference]** None of the free, instant, licensed sources gives real listing photos. Photos exist only in MLS-licensed feeds (Repliers, Spark, SimplyRETS live) or in scrapers.

**Fallback 1: Google Street View Static API**
- **[sourced]** It falls under the Essentials SKU, with 10,000 free requests a month since March 2025, about $7 per 1,000 after that, and a maximum size of 640×640 ([pricing overview](https://developers.google.com/maps/billing/overview/), [usage and billing](https://developers.google.com/maps/documentation/streetview/usage-limits?authuser=1), search snippets).
- **[sourced]** The metadata request is free and unlimited; use it to check whether imagery exists before rendering ([usage and billing](https://developers.google.com/maps/documentation/streetview/usage-limits?authuser=1), search snippet).
- **[sourced]** Only `pano_id` may be cached. Google's general Maps policies forbid pre-fetching or storing content ([service terms 2024-04](https://cloud.google.com/maps-platform/terms/maps-service-terms/index-20240422), [Maps JS policies](https://developers.google.com/maps/documentation/javascript/policies?authuser=5), search snippets).
- **[sourced]** Google content shown without a Google map needs the Google logo and attribution ([Places policies](https://developers.google.com/maps/documentation/places/web-service/policies?authuser=6), search snippet).
- **[inference]** Google's terms broadly bar using Google content alongside a non-Google map. I recall this but did not verify it this session. Safest is Google for both the card images and the fullscreen map, or Mapbox for both.
- **[inference]** Implement it as follows:
  - Generate signed image URLs on the server, never storing the image bytes.
  - Restrict the key, and include ChatGPT's generated widget origin.
  - Use Street View's own "Google" watermark, plus alt text such as "Street View of 123 Main St (not a listing photo)."

**Fallback 2: Mapbox Static Images**
- **[sourced]** 50,000 requests a month are free, then $1 per 1,000. OpenStreetMap/Mapbox attribution is legally required, either as the default watermark or elsewhere on the page ([Mapbox pricing](https://www.mapbox.com/pricing), [static images docs](https://docs.mapbox.com/api/maps/static-images.md), search snippets).
- **[inference]** A pin on a map is a weak "photo," but it is license-clean. Use it only where Street View metadata returns no imagery.

**Decision [inference]**
- Card image: Street View, falling back to a satellite or static map.
- Label it honestly on the card: "Street view · not a listing photo."
- Link out to the listing brokerage, or to a search on the address, for real photos.
- This is defensible, and it is the same "honest data" story Ali values.

### 4. MLS, IDX and industry rules
**IDX display rules**
- **[sourced]** NAR's IDX policy requires the listing brokerage to be shown in a readily visible color and typeface. Thumbnails of 200 characters or fewer are exempt only if they link to a full display that carries the disclosures ([NAR IDX policy 7.58](https://www.nar.realtor/handbook-on-multiple-listing-policy/advertising-print-and-electronic-section-1-internet-data-exchange-idx-policy-policy-statement-7-58), search snippet).
- **[sourced]** Displays must refresh "not less frequently than every 12 hours" ([NAR IDX policy](https://www.nar.realtor/handbook-on-multiple-listing-policy/advertising-print-and-electronic-section-1-internet-data-exchange-idx-policy-policy-statement-758), search snippet).
- **[sourced]** Since 2022, the listing brokerage's email or phone number must also be shown ([2022 MLS changes](https://www.nar.realtor/about-nar/policies/summary-of-2022-mls-changes), search snippet).
- **[inference]** IDX rules bind MLS participants, meaning brokers. A non-broker solo developer can't hold an IDX feed at all without a sponsoring broker, which is why every MLS-feed row above is "too slow." RentCast data isn't IDX, but borrowing IDX conventions makes the product look professional and trustworthy:
  - show the brokerage name
  - show the last-checked time
  - aim for refresh within 12 hours

**NAR's 2025 policy changes**
- **[sourced]** NAR's "Multiple Listing Options for Sellers" policy (Mar 25, 2025; MLS deadline Sep 30, 2025) keeps Clear Cooperation. It adds "delayed marketing exempt" listings, which are withheld from IDX and syndication for an MLS-set period, and keeps office exclusives, which are filed with the MLS but not disseminated ([NAR press release](https://www.nar.realtor/press-releases/nar-introduces-new-mls-policy-to-expand-choice-for-consumers), [FAQ 2025-05-21](https://www.nar.realtor/sites/default/files/2025-05/multiple-listing-options-for-sellers-faq-2025-05-21.pdf), search snippets).
- **[inference]** Any portal or API, RentCast included, now structurally misses some inventory. No source has every US listing. Don't claim "all homes for sale."

**MLS AI clauses**
- **[sourced]** Metro MLS bars AI training or ML use of its data without written permission. Its definition includes embeddings and vector databases ([NAR AE article](https://www.nar.realtor/news/aexperience/make-it-a-policy-to-protect-mls-data-from-ai-misuse), search snippet).
- **[sourced]** Bright MLS bars downloading its data to train AI, and other MLSs are adding similar clauses ([RISMedia](https://www.rismedia.com/2026/09/03/how-ai-tools-are-exposing-mls-data-and-your-brokerage-to-risk/), search snippet).
- **[sourced]** NAR leaves the assessment of AI tools to each MLS ([WAV Group, Jul 2026](https://www.wavgroup.com/2026/07/03/stop-giving-ai-another-brokers-listing/), search snippet).
- **[inference]** A ChatGPT app that passes MLS listing text to an LLM sits in a gray zone. Embedding the data would breach the Metro MLS wording. This is one more reason to stay off MLS feeds for the take-home, and a good README talking point.

**Zillow's listing-standards fight**
- **[sourced]** Zillow's April 2025 listing access standards block listings that were publicly marketed for more than 24 hours before reaching the MLS ([NAR](https://www.nar.realtor/magazine/real-estate-news/law-and-ethics/judge-rejects-compasss-request-to-block-zillows-private-listing-rule), search snippet).
- **[sourced]** Compass sued and lost its injunction request ([NAR](https://www.nar.realtor/magazine/real-estate-news/law-and-ethics/judge-rejects-compasss-request-to-block-zillows-private-listing-rule), search snippet).
- **[sourced]** Compass dropped the suit in March 2026 after Zillow revised its rules ([The Real Deal](https://therealdeal.com/national/2026/03/18/compass-dismisses-lawsuit-against-zillow), search snippet).
- **[sourced]** In May 2026, Zillow sued MRED and Compass ([Zillow](https://www.zillow.com/news/zillow-sues-mred-compass/), [Axios](https://www.axios.com/local/chicago/2026/05/13/zillow-lawsuit-mred-compass-private-listings-chicago-housing-market), search snippets).
- **[inference]** The industry is fighting over who controls listing access. The pitch: "we use a licensed aggregator, show provenance on every card, and are explicit about coverage gaps (private and office-exclusive listings)." That mirrors HiringCafe's ghost-job stance.

### 5. What we can honestly claim about freshness
- **[sourced]** Each listing carries `lastSeenDate` (the last date it was seen active), `removedDate`, and `daysOnMarket` ([listings schema](https://developers.rentcast.io/reference/property-listings-schema), search snippet).
- **[inference]** Claims we **can** make:
  - "Active as of <lastSeenDate>; we fetched it <cache timestamp>."
  - "On market <N> days."
  - "Price cut $X on <date>," taken from `history`.
- **[inference]** Claims we **cannot** make:
  - "real-time"
  - "MLS-direct"
  - "every listing"
- **[inference]** Ghost-listing filter: hide any listing whose `lastSeenDate` is more than about 3 days before fetch, or whose `removedDate` is set. Report the count, for example "hid 14 listings not seen active in 3+ days." This is a direct analog of HiringCafe's ghost-job killing.
- **[inference]** Every card footer should read: "RentCast · Listed by <listingOffice.name> · checked <relative time>."

## What this means for homefit
1. **Primary source:** RentCast `/listings/sale` and `/listings/rental/long-term`. Sign up today, spend 1–2 calls confirming the real JSON (photos? description? lat/long?), and save the samples as fixtures.
2. **Snapshot cache:**
   - Pull 4–6 demo metros, for example Austin, Denver, Raleigh, Phoenix and the SF Peninsula (to match the Caltrain example), for sale and rent, with `status=Active` and `limit=500`. That is about 15–25 calls.
   - Store the results in SQLite or a JSON file on the server.
   - Run all search, filtering and ranking locally against the snapshot.
   - Refresh once on Thursday night, before Ali tests.
3. **Quota guard:** RentCast has no hard cap, so add our own call counter.
   - Live calls happen only for a city outside the snapshot, and at most one per query.
   - Above about 40 calls a month, return cached-only results with a message.
   - Alternatively, pay about $74 for one month to remove the risk; this is cheap insurance for the demo.
4. **Fallback when RentCast fails:** serve the snapshot with a visible "data as of <date>" note. Never substitute the SimplyRETS fake listings; if used at all, they must be labeled "sample data."
5. **Card image:**
   - Use Street View Static via signed URL, after a metadata check, with alt text and a "not a listing photo" label.
   - If there is no imagery, use a static satellite or map image.
   - Keep the map vendor consistent with the fullscreen map (Google for both, or Mapbox for both).
6. **Provenance on every card:** listing brokerage name, source, and last-checked time. Mirror IDX conventions even though they don't bind us.
7. **"Hidden criteria" feature:**
   - If the description is absent, drive it from structured fields (HOA, year built, lot size, listing type, price cuts) plus enrichment (FEMA flood, commute, schools).
   - Say this in the README instead of faking text extraction.
   - If RentCast does return a description, use it.
8. **Context layer (optional):** HUD FMR or Census median rent, for "priced X% above the area median rent."
9. **README section, "Why not Zillow or MLS data":** MLS feeds need broker sponsorship, several MLSs ban AI use, scrapers have no license, and private or office-exclusive listings mean no source is complete.

## Open questions and limits
- **Blocked:** WebFetch and curl to rentcast.io, developers.rentcast.io, api.simplyrets.com and other vendor hosts failed: the host would not resolve, or the proxy returned 403. Every vendor claim above comes from **search snippets**, not full pages. To unblock, allow those hosts in the session's network settings.
- **Unverified (most important):**
  - Whether RentCast's listing schema includes `photos` or `description`. Settle it with one API call.
  - The exact RentCast overage price and paid-tier prices, which come only from third parties.
  - RentCast's actual ToS wording on caching and redistribution.
- **Unverified:**
  - Whether the SimplyRETS demo data includes photo URLs.
  - Repliers' current pricing and whether its sample data has photos.
  - Whether ATTOM's current trial includes listings.
- **Unverified:** the exact Street View Static policy on image storage and on use next to non-Google maps. I didn't see the Street View policies page itself.
- **Unverified:** current Bridge and Trestle pricing and sandbox availability.
- **Not checked:** Redfin data center license terms.
- **Not checked:** coverage of RentCast rental listings in specific demo metros. Check with the first real calls.
