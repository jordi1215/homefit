# 04 — Real-data options for homefit, including "can we just scrape?"

Researched Thu Dec 10, 2026, 12:30–12:55 PM PT (America/Los_Angeles). Builds on `03-real-data.md`.
Rules followed: no sign-ups, no spend, no contact with anyone, **no scraping**. The only requests to the listing sites were `robots.txt`, public terms/help pages, and public data-portal pages (Redfin Data Center, HUD layer metadata). I requested no listing pages and no listing records. Raw copies are in `/workspace/homefit-research/raw04/`.
Not legal advice. Where I could not verify something I say **UNVERIFIED**. Facts that came only from a search-engine summary, not a page I read, are marked **(search summary)**.

---

## 1. Recommendation (read this first)

**Do not scrape.** Every one of the five portals bans it in writing, three of them go out of their way to ban AI use, and the one thing that would make scraping tempting (photos and rich fields) is exactly what the case law punishes hardest. For a hiring take-home it also adds nothing a reviewer can see.

**Ranked plan**

| # | Option | Works by Fri? | $0, no auto-charge risk? | Legal enough? | Feels good in ChatGPT? |
|---|---|---|---|---|---|
| **1** | **One-time RentCast snapshot, fetched locally by Jordi with a hard in-code call cap, trimmed and shipped with the deploy.** Runtime never calls RentCast and holds no key. Falls back to the labeled demo set. | Yes, if sign-up takes under ~1 hour. | Nearly. Server-side there is no cap, so the guard is code plus a cap on the key's lifetime (§4). Card at sign-up is **UNVERIFIED**. | Yes. Licence explicitly allows storing and public display with no attribution (03). One caveat: don't publish the raw dump (§4.4). | Good. Real addresses, prices, lat/lng, days on market. No photos or pet/yard text, so the receipt's "not stated" path becomes common. |
| **2** | **Honest hybrid, no sign-up:** keep synthetic listings, label them "Demo data" everywhere, and add *real* aggregate context (HUD Fair Market Rents, Zillow ZORI, Redfin or Realtor.com market stats) so the receipt says things like "this 2BR is 12% above HUD's FY2027 FMR for the area". | Yes. Downloads plus a small preprocess, about 2–3 h. | Yes, fully. | Yes, with attribution (§3.2 table). Redfin's data is non-commercial only, which fits a take-home. | OK. Listings are fake but labeled, and the context is real. Weakest on "real homes". |
| 3 | Do #1 *and* #2: real snapshot where available, aggregates for context, demo fallback. | Tight but doable. Do #1's fetch first, then #2 only if time remains. | Same as #1. | Same. | Best. |
| 4 | Live RentCast per search with a counter. | Yes. | **No.** Reviewer traffic plus a serverless counter bug turns into $0.20 per request, uncapped. | Yes. | Slightly fresher. Not worth the risk. |
| 5 | Redfin "Download All" CSV, committed. | Yes. | Yes. | **No.** Personal-use feature. Republishing in a public app breaks Redfin's terms (§3.1 and the §3.2 table). | Good. |
| 6 | HUD REO open data (real FHA foreclosure homes for sale). | Partly. | Yes. | Yes (US gov open data). | **Poor.** Only address, lat/lng and dates. No price, beds or baths (§3.2). |
| 7 | Scraping any portal or Craigslist. | Maybe. Datacenter IPs are likely blocked. | Yes, in dollars. | **No.** | n/a |
| 8 | Public MLS/IDX/RESO feeds. | **No.** Access is by data-owner approval, and IDX is for MLS participants (§3.2). | n/a | n/a | n/a |

**What to do tonight, in order**
1. Jordi signs up for RentCast's Developer plan himself, with the key stored in his own password manager. Never paste it in chat or a repo.
2. Add the fetch script with the **hard cap of 10 attempts** in §4. Run it locally for 4–6 calls, one per metro per mode, with `limit=500`.
3. Immediately afterwards, **delete or regenerate the API key** in RentCast's dashboard. After that, nothing anywhere can call the API on his account. That removes the leaked-key bill described in 03 (T §13.6).
4. Ship the trimmed snapshot with the deployment and use the README text in §5.
5. If sign-up or the card prompt is a problem, fall back to #2. Everything in #2 needs no account.

---

## 2. Corrections and refinements to `03-real-data.md`

I re-fetched RentCast's pricing page and billing docs at about 12:49 PM PT today and compared them with 03's raw copies. The billing page is byte-identical in its first 3,000 characters, and pricing and overage ($0, 50 requests, $0.20 each) are unchanged. **I found no factual errors in 03's pricing or terms claims.** The photo claim also holds: the live listings schema has no photo, description or pet field. These are things to fix or add:

1. **"~4 calls refresh both metros" overstates coverage.** One call returns at most 500 listings, sorted by `lastSeenDate` newest first (03 §1). A 500-row call is a *sample of the most recently seen listings*, not the metro. Describe the snapshot that way in the README, and use `latitude`/`longitude`/`radius` rather than `city` so one call can span a metro.
2. **Count attempts, not only HTTP 200s, in the quota guard.** RentCast bills only 200s, but a request that times out on your side can still be a 200 on theirs. Counting every attempt is the safe direction. 03 §4.3 says "Count only 200s", so change it.
3. **03 §4 implies committing the snapshot to `data/`. If the repo is public, that conflicts with RentCast's own terms.** API Terms §2(iii) says you shall not "knowingly allow unauthorized parties to scrape or otherwise unlawfully obtain the API Data through any of your applications, infrastructure or portals … or fail to use commercially reasonable measures to prevent such" ([terms-api.txt](https://www.rentcast.io/terms-api), raw copy in `raw/`). A public JSON of 2,000 listings is a bulk download. See §4.4.
4. **The runtime quota guard in 03 §4.3 (a counter in Blob/KV, 40/month and 10/day) is unnecessary if runtime never calls RentCast.** Moving the cap into the one-off fetch script is simpler and safer.
5. **The card question is still open, with a little more evidence.** The billing doc says "If any of your API subscription payments fail, your API access will be suspended" and that the saved payment method is used for the subscription. It still never says a card is required for the Developer plan. Treat the card as likely required. Source: [billing-and-pricing](https://developers.rentcast.io/reference/billing-and-pricing), raw `raw04/recheck/billing.md` lines 48, 77.
6. **Added detail:** billing runs on the anniversary of activation, not the calendar month. Large overages can also trigger mid-period invoices ("may generate additional invoices and charges for these fees in the middle of your regular billing period").
7. The 03 flag on the RapidAPI Realtor wrappers is confirmed by Realtor.com's own terms (§3.1 below).

---

## 3. Detail

### 3.1 Scraping the five sites: robots.txt, terms, blocking

All fetched Dec 10, 2026, about 12:30 PM PT, from this box. This is a datacenter IP, **not** a Vercel IP.

#### robots.txt as fetched

| Site | HTTP | Relevant lines (quoted) |
|---|---|---|
| **Zillow** `https://www.zillow.com/robots.txt` | 200 | Header: `# Access to and use of Zillow.com is governed by our Terms of Use. See https://www.zillow.com/corp/Terms.htm`. Under `User-agent: *`: `Disallow: /homes/` with narrow carve-outs such as `Allow: /homes/for_sale/$` and `Allow: /homes/for_rent/$`, plus `Disallow: /api/`, `Disallow: /async-create-search-page-state`, `Disallow: /*?searchQueryState=*`. Separate blocks name `Claude-User`/`ClaudeBot`/`Claude-SearchBot` with similar allow lists. Meta and Amazon AI crawlers get `Disallow: /` with only CMS/blog paths allowed. |
| **Redfin** `https://www.redfin.com/robots.txt` | 200 | `User-agent: *` has `Disallow: /stingray/` plus `Allow: /stingray/*/*/newest_listings.rss`, `Disallow: /myredfin/`, `Disallow: /tools`. `User-agent: FireCrawlAgent` / `Disallow: /`. `AmazonAdBot` and several others `Disallow: /`. |
| **Realtor.com** `https://www.realtor.com/robots.txt` | 200 | First line: `# LEGAL NOTICE: Per https://www.realtor.com's Terms of Service, scraping data from this website is unauthorized without the express written permission from Move Sales, Inc., operator of https://www.realtor.com.` Then `Disallow: /map`, `/realestateandhomes-search/*/pg-`, `/realestateandhomes-search/*/radius-`, `/rentals/*?view=map*`, `/apartments/*/*-rentals`, plus `Google-CloudVertexBot`, `Meta-ExternalAgent` and `GoogleOther` all `Disallow: /`. |
| **Apartments.com** `https://www.apartments.com/robots.txt` | **403** | An `Access Denied` page from Akamai (`server: AkamaiGHost`, error URL `errors.edgesuite.net`). **I could not read the file.** |
| **Craigslist** `https://sfbay.craigslist.org/robots.txt` and `austin.` | 200 | `User-agent: *` and then only `Disallow: /reply`, `/fb/`, `/suggest`, `/flag`, `/mf`, `/mailflag`, `/eaf`, `/sitemap/`. Listing pages are not disallowed. |

Two notes:
- `robots.txt` is a crawler convention, not a licence. Realtor.com's file says as much by pointing to its terms. For Craigslist, "allowed by robots.txt" does not make scraping allowed, because its terms ban it outright (below).
- ChatGPT's user agent is not named in any of these files. I grepped for `ChatGPT`, `GPTBot` and `OAI-`. Only `OAI-AdsBot` appears (Realtor.com), so the `*` rules apply.

#### Terms of service (read from the sites, quotes exact)

| Site | Terms (version) | Key clauses |
|---|---|---|
| Zillow (also Trulia, HotPads, StreetEasy, per its §2) | [Terms of Use, updated Oct 28, 2025](https://www.zillow.com/z/corp/terms/) (read via WebFetch, since a direct request got a PerimeterX 403) | You may not "conduct automated queries (including screen and database scraping, spiders, robots, crawlers, bypassing "captcha" or similar precautions, or any other automated activity with the purpose of obtaining information from the Services)". Also no "reproduce, publicly display, or otherwise make accessible on or through any other website, application, or service … underlying images of or information about real estate listings". Copying is allowed only "without the aid of any automated processes and only as necessary for your personal use". |
| Redfin | [Terms of Use, updated Sept 29, 2025](https://www.redfin.com/about/terms-of-use), §2.3.4–2.3.5 | "No Right to Reproduce. These Terms do not provide you a license to use, reproduce, distribute, display or provide access to any portion of the Services on Third Party Sites or otherwise." "No Scrubbing or Scraping. You may not automatedly crawl or query the Services for any purpose or by any means … unless you have received prior express written permission." An MLS addendum in the same page adds: "intended solely for the private, non-commercial use by individuals … prohibited uses include commercial use, 'screen scraping', 'database scraping'". |
| Realtor.com (Move, Inc.) | [Terms of Use](https://www.realtor.com/terms-of-service/) (page prints no date I could find) | The strictest. No one may "access, view, retrieve, … collect, scrape, text mine or data mine, index, process, store, harvest, or otherwise ingest the Move Network or any Content … by any automated means (e.g., robot, spider, webcrawler, script, … browser automation tool, API client, **AI agent or assistant** …)". Also: "You shall not harvest, ingest, or use any Content for any machine learning or artificial intelligence purposes, including … **grounding** or otherwise utilizing in any large language models … or AI agents or assistants." A ChatGPT app built on Realtor.com data is literally this. |
| Apartments.com (CoStar) | [Terms of Service, "Last updated: October 6, 2026"](https://www.apartments.com/grow/about/terms-of-service) **(search summary; both of my direct fetches returned 403 or timed out)** | Prohibits any "robot, spider, scraper, tool, agent, browser extension, or other automatic device … to access, monitor, copy, extract, collect … for any unauthorized purpose, including to train, fine-tune, or improve any artificial intelligence or machine learning system, including as input to generative artificial intelligence or retrieval-augmented generation". "Materials are intended for personal and noncommercial use only." The 2021 version already banned robots and spiders. |
| Craigslist | [Terms of Use, last updated Aug 16, 2019](https://www.craigslist.org/about/terms.of.use) | "You agree not to copy/collect CL content via robots, spiders, scripts, scrapers, crawlers, or any automated or manual equivalent (e.g., by hand)." Also bars software that interacts with CL "e.g. for … searching". **Liquidated damages:** "(K) aggregating, displaying, framing, copying … CL content … $3,000 for each day", and "(L) … more than 1,000 pages of CL in any 24-hour period - $0.25 per page". |

#### Case law (what I read vs. what I only saw summarized)

- **Van Buren v. United States, 141 S. Ct. 1648 (2021)** (cite as quoted in the hiQ opinion). The CFAA asks a "gates-up-or-down" question: can you access the system or not? It does **not** hold that scraping is fine. Footnote 8 reserves the key question: "we need not address whether this inquiry turns only on technological (or 'code-based') limitations on access, or instead also looks to limits contained in contracts or policies." Read at [Cornell LII](https://www.law.cornell.edu/supremecourt/text/19-783).
- **hiQ Labs v. LinkedIn (9th Cir. Apr 18, 2022, on remand after Van Buren).** The panel affirmed the preliminary injunction. It said Van Buren "reinforced" that hiQ had raised serious questions about whether LinkedIn can use the CFAA to block access to *publicly available* profiles. It also cites its own earlier rule that "a violation of the terms of use of a website—without more—cannot establish liability under the CFAA" (Facebook v. Power Ventures). Read the opinion: [ca9 PDF](https://cdn.ca9.uscourts.gov/datastore/opinions/2022/04/18/17-16783.pdf).
  **How it ended:** it did not end well for the scraper. On Dec 8, 2022 the court entered a consent judgment: **$500,000 against hiQ**, a permanent injunction against automated access "whether logged in to a LinkedIn account or not, without express written permission", and **deletion of hiQ's scraping code and all LinkedIn data**. Read the [judgment text](https://newmedialaw.proskauer.com/wp-content/uploads/sites/49/2022/12/hiQvLinkedIn-Consent-Judgment-and-Permanent-Injunction-12-08-22.pdf). The month before, the district court had found hiQ breached the User Agreement by creating fake accounts and copying URL data ([Orrick InfoBytes summary](https://infobytes.orrick.com/2022-12-14/parties-reach-agreement-resolve-data-scraping-allegations/)). Lesson: public pages probably aren't a CFAA crime, but **contract claims still bite**.
- **Meta v. Bright Data (N.D. Cal. Jan 23, 2024, Judge Chen).** The court granted Bright Data summary judgment on Meta's *breach of contract* claims and left a tortious-interference claim ([order](https://docs.justia.com/cases/federal/district-courts/california/candce/3:2023cv00077/406956/181)). The reasoning, per the summary, was that Facebook's and Instagram's terms govern use by account holders while logged in, not scraping public data while logged off. **Limits for homefit** (my analysis): this turns on how Meta drafted its terms. Realtor.com's and Apartments.com's terms are drafted to bind any "access" or "use … by any automated means", and Apartments.com's says it binds anyone who visits "including through a bot". I wouldn't lean on Bright Data.
- **Craigslist v. 3Taps (N.D. Cal. 2013, Judge Breyer, 964 F. Supp. 2d 1178; cite from a search result, opinion not read).** Per [EFF](https://www.eff.org/deeplinks/2015/06/padmapper-and-3taps-settle-suit-craigslist-over-use-real-estate-facts), the court "rejected some of craigslist's copyright arguments but allowed its CFAA claim to go forward". The search summary adds that this followed Craigslist's cease-and-desist letter and IP blocking, with 3Taps using proxies to evade the block. It settled on June 29, 2015: 3Taps and PadMapper agreed to stop using Craigslist data, and 3Taps paid $1M (to be donated to EFF). **This is the closest precedent to homefit**, a rental-listings aggregator, and it ended with the aggregator losing its data source.
- **CoStar v. Xceligent (real-estate listings, photos).** Per CoStar's own counsel ([Williams & Connolly, Oct 2019](https://www.wc.com/news/costar-adversary-agrees-to-500-million-judgment-in-copyright-case/)), Xceligent agreed to a **$500M judgment** for copying almost 40,000 images. This is a one-sided source, and the entry date I saw only in a search snippet. The point for homefit: *photos are where the money damages are.* Don't ship scraped photos under any circumstances.
- **CoStar v. Zillow (W.D. Wash. 2:25-cv-02591).** Open per docket search results. CoStar's amended complaint (Mar 2026) alleges Zillow used 50,000+ copyrighted photos. It is a photo-copyright case, not a scraping case, and it shows photos are actively litigated this year ([Real Estate News, Mar 27, 2026](https://www.realestatenews.com/2026/03/27/costar-claims-zillow-is-still-using-over-50k-copyrighted-photos), headline only).
- **Zillow v. Datafiniti (not a suit).** Zillow sent a cease-and-desist on Feb 1, 2021, alleging "systematically harvesting" data and photos in violation of its terms and copyright, and demanded Datafiniti stop and delete the data ([Inman](https://www.inman.com/2021/02/02/zillow-orders-data-company-to-stop-scraping-its-content/)). Redfin said its terms "clearly prohibit scraping".

**Bottom line on the law (my reading):** scraping public listing pages is unlikely to be a federal crime after hiQ and Van Buren (in the Ninth Circuit; other circuits differ), but (a) all five sites' terms prohibit it and hiQ shows contract claims can end in a $500,000 judgment plus deletion of the data and code; (b) Craigslist's liquidated-damages clause is explicit about *displaying* its content; (c) if the site has an active technical block and you route around it, 3Taps is the risk; (d) photos and descriptions are copyrightable even if facts aren't.

#### Practical blocking

| Site | Evidence I saw first-hand | Third-party claims (not verified by me) |
|---|---|---|
| Zillow | A plain HTTP request to a *terms page* from this box returned **HTTP 403 "Access to this page has been denied"** with a PerimeterX/HUMAN "Press & Hold" captcha (`_pxAppId`, `px-captcha`). Robots.txt itself returned 200 via CloudFront. | none needed |
| Apartments.com | Both `/robots.txt` and `/about/terms-of-service` returned **403** from `AkamaiGHost` (Akamai). | none needed |
| Realtor.com | The 200 response set a `__bot=false` cookie, meaning it classifies visitors. | Kasada protection, datacenter-IP tests blocked ([Crawlora](https://crawlora.net/anti-bot-index/site/realtor.com), [Fetch Router](https://fetchrouter.dev/benchmark)). Vendor marketing, so treat as unverified. |
| Redfin | Robots.txt and the terms page returned 200. | AWS WAF, not Cloudflare, datacenter test blocked ([undetectedlabs](https://undetectedlabs.com/sites/redfin.com)). Unverified. |
| Craigslist | Robots.txt returned 200. | Search-RSS URL returned a "blocked" page in Nov 2026 ([DealScanner](https://trydealscanner.com/blog/craigslist-search-alerts)). Unverified. |

**Would Vercel serverless IPs be blocked?** UNVERIFIED, since I did not request any listing page. What I know: Vercel Functions use a "shared, rotating pool of outbound IP addresses" unless you pay for Static IPs on Pro/Enterprise ([Vercel docs, search summary](https://vercel.com/docs/networking/static-ips)). The only evidence from this task is that this box's datacenter IP got PerimeterX and Akamai 403s on ordinary pages from two of the five sites. Cloud IPs should be expected to hit the same walls. Getting through would mean evading the block, which is the "circumvention" fact pattern in 3Taps and the "bypassing captcha" clause in Zillow's terms.

### 3.2 Gray-zone and cleaner sources

| Source | Licence / terms | Active listings or aggregates? | Fields | Effort | Verdict |
|---|---|---|---|---|---|
| **MLS IDX / RESO Web API (via Bridge, MLS Grid, Spark)** | NAR: IDX "gives MLS participants the ability to authorize limited electronic display of their listings by other participants" ([NAR](https://www.nar.realtor/about-nar/policies/internet-data-exchange-idx)). Bridge: "Access to the Bridge platform is typically initiated by the data owner … all access is at their discretion" ([Bridge docs](https://www.bridgedataoutput.com/docs/platform/Dashboard/registration)). | Real (live) | Full RESO fields incl. photos | **Blocked.** Requires a data-owner invite, plus a licence and fees. Non-brokers generally can't get IDX unless the MLS allows it (search summary). | Not reachable by Fri. |
| Bridge **Test dataset** | Every application is auto-approved for a "machine-generated" Test dataset. The API Explorer's default public token reaches only that dataset. | Fake | RESO-shaped | Low, but an account is needed for your own token. | No gain over our demo data. Useful only as a schema reference. |
| **Redfin Data Center** (aggregates) | Downloads page: "**Data may be used for non-commercial purposes only, with attribution to Redfin.**" ([downloads](https://www.redfin.com/news/data-center/downloads/)) | Aggregates only | Median sale/list price, days on market, inventory etc. by region, ZIP and metro. Field list from third-party docs, not read by me. Files are gzipped TSVs on `redfin-public-data.s3.us-west-2.amazonaws.com/redfin_data_center`. | Medium. County file is "hundreds of MB uncompressed" per a third party. | **Good for context.** Non-commercial fits a take-home, but state it in the README. |
| **Redfin "Download All" CSV** | Redfin help (updated Jan 17, 2024): click "Download All" at the bottom of the results table. "There is a 350-home cap", it needs 20+ results, and is "only … available if the local MLS allows it" ([help](https://support.redfin.com/hc/en-us/articles/360016476931-Downloading-Data)). Third-party pages dated Oct–Dec 2026 say it still exists. **I could not test it (no browser) and did not try.** Terms §2.3.4/2.3.5 forbid scripting it, and redistributing in a public app is "reproduce … on Third Party Sites". | Real active listings | "Sales price, time on Redfin, Bed, Bath count, etc." No photos mentioned. | Low, manual. | **Not for a public app.** |
| **Zillow Research datasets** | [Data page](https://www.zillow.com/research/data/) says "Download Zillow's home value index, rent index, forecasts, for-sale inventory, and other housing data for use in your own analyses." **No licence text on the page.** The Terms of Use (§1.C) allow "Aggregate Data" from Local-Info Pages to be shown "only so long as the Zillow Companies are cited as a source on every page … including 'Data Provided by Zillow Group'". Whether that covers the Research CSVs is **UNVERIFIED**. | Aggregates | ZHVI, ZORI (rent index), inventory, new listings, median list price, days to pending, price cuts. Geography levels not stated on the page. | Low to medium. | **Good for context**, with the Zillow Group citation. |
| **Realtor.com Research data** | [Data library](https://www.realtor.com/research/data/): "Please attribute to Realtor.com Economic Research … In use on digital properties, please include a link to our data library." No formal licence. | Aggregates | Monthly inventory, active listing count, median list price, days on market, hotness. Down to **ZIP**, updated Dec 7, 2026 (through Nov 2026). | Low. CSVs per metro/county/ZIP. | **Good for context.** Note this site's *product* terms ban AI use of its listings, but the research page offers these files for use with attribution. |
| **HUD Fair Market Rents** | US federal data. HUD User API terms: show "This product uses the HUD User Data API but is not endorsed or certified by HUD User", 60 queries/min ([ToS](https://www.huduser.gov/portal/dataset/api-terms-of-service.html)). The XLSX files on the FMR page need no API at all. FY2027 documentation is already on [the page](https://www.huduser.gov/portal/datasets/fmr.html). Whether the API needs a token is **UNVERIFIED**. | Aggregates (40th-percentile gross rent by area) | 0–4BR FMRs by metro, county or ZIP area, FMR history back to 1983. | Low. | **Best $0 rent benchmark.** Safest licence of all the context sources. |
| **HUD REO — FHA single-family foreclosures for sale** | Open data on ArcGIS. The Data.gov record has no licence field, only a no-warranty disclaimer. Dataset page: [FHA Single Family REO Properties For Sale](https://hudgis-hud.opendata.arcgis.com/datasets/HUD::fha-single-family-reo-properties-for-sale). `hudhomestore.gov/robots.txt` is `User-agent: *` / `Disallow: /`, and I found no terms permitting automated reading of the Home Store site itself. | **Real homes for sale**, snapshot quarterly. Layer last edited Oct 23, 2026, 10:30 AM PDT. | Verified from the layer schema: case number, address parts, city, state, ZIP, census block/tract, lat/lng, acquired/closed dates. **No price, beds, baths, sqft or photos.** I did not query records. | Low to download, but useless without price or beds. | Skip, or mention as a possible "FHA foreclosure" flag. |
| **Fannie Mae HomePath** | [Legal disclosure](https://www.fanniemae.com/about-us/legal-disclosure) §8.1: HomePath content may be used "for individual, non-commercial use and for use by individuals and entities, such as buyers and real estate agents, transacting business with Fannie Mae"; no one may "resell, republish, print, download, copy, retransmit or display" it "without Fannie Mae's prior specific written approval". It also bans scraping and using content for AI training or "otherwise rely on Contents as training data". `homepath.fanniemae.com/robots.txt` returns an HTML app shell, not a robots file. | Real REO listings | Photos etc., but not licensed | n/a | No. I found no public listings API. |
| **Freddie Mac HomeSteps, VA REO, USDA REO** | Not checked. | | | | UNVERIFIED. Probably the same non-commercial pattern. |
| **GSA realestatesales.gov** | Federal property sales, mostly not houses. I found no listings API (search summary). | Real but few | Address, type, sale type, bid status | n/a | Skip. |
| **County assessor / open-data portals** | Example: DataSF *Assessor Historical Secured Property Tax Rolls* (`wv5m-vpq2`). The search result lists fields incl. bedrooms, bathrooms, property_area, year built, and says PDDL 1.0 (public-domain dedication). **I could not open the page, so the licence is unverified.** | Parcel facts, **no listing status or price** | Beds, baths, sqft, year built, assessed values | Medium per county. | Not a listings source. RentCast's `/properties` call already gives county-record features for the same purpose. |
| **Craigslist RSS** | Craigslist's own help page `/about/help/rss` returned only a generic help index (no RSS content). Third-party sources say search RSS was killed around Oct 2020 (HN thread, SearchTempest reply, Open RSS) and a Nov 2026 test got a "blocked" page ([apiserpent](https://apiserpent.com/blog/how-to-scrape-craigslist-python-node), [Open RSS](https://openrss.org/feeds/craigslist)). I did not test it. | n/a | n/a | n/a | **Treat as gone.** Terms ban it anyway. |
| **Redfin `newest_listings.rss`** | robots.txt explicitly `Allow`s `/stingray/*/*/newest_listings.rss` for `User-agent: *`. **I did not request it.** Terms §2.3.5 still ban automated queries without written permission. | Real new listings | UNVERIFIED | Low | The only "allowed by robots" listing feed I found, but terms-barred. Not recommended. |
| **Apartment List rent estimates** | Free monthly CSVs per the search summary, but its terms bar redistribution and commercial use. Not read directly. | Aggregates | Rent estimates by metro/county/city | Low | Skip. Zillow ZORI and HUD FMR cover the same ground. |
| **Realtor.com feeds / RapidAPI "Realtor" wrappers** | Move's terms ban API clients and AI agents (§3.1). Wrappers are scrapers (03). | Real | Photos | n/a | **No.** |
| **Zillow Bridge / ATTOM / Estated / SimplyRETS demo** | See 03 (invite-only, evaluation-only, no longer marketed, fake demo data). | | | | No change. |

### 3.3 Hybrid designs, compared

| Design | Pros | Cons |
|---|---|---|
| **A. RentCast snapshot (rec. #1).** 4–6 calls once, local only. | Real listings. Licence is clean. Zero runtime cost or risk. | Needs Jordi's sign-up, and the card is unverified. No photos or pet/yard data. Snapshot goes stale. |
| **B. Aggregates + labeled demo (#2).** | No account. No cost. Legally trivial. | Listings are synthetic, so a reviewer may be less impressed. |
| **C. A + B.** | Best demo. The receipt can say "$X vs. HUD FMR" on real listings. | More work, with the deadline tomorrow. |
| **D. Cached RentCast snapshot with a *live* top-up.** | Fresher data. | Needs a runtime counter (shared storage on serverless) and still has the uncapped-overage risk. Rejected. |

---

## 4. Removing the auto-charge risk, exactly

RentCast has no hard cap and no way to turn overages off. "We do not currently support hard usage caps or automatic API request blocking when you reach your current plan's monthly request limit" ([billing](https://developers.rentcast.io/reference/billing-and-pricing)). So the protection has to be structural.

1. **Keep the key out of the deployed app.** `RENTCAST_API_KEY` lives only in Jordi's local `.env` (gitignored), never in Vercel env vars. With no key in production, ChatGPT traffic cannot incur a charge, and the deployed app has no code path to the API.
2. **Hard cap in the fetch script**, a constant in code, not an env var, so a stray env value can't raise it:
   ```ts
   // scripts/quota-guard.ts  (sketch, untested)
   const HARD_CAP = 10;                    // lifetime cap, 20% of one month's 50 free calls
   const FILE = ".rentcast-usage.json";    // gitignored; deliberately never resets
   function reserve(): void {
     const u = existsSync(FILE) ? JSON.parse(readFileSync(FILE, "utf8")) : { n: 0 };
     if (u.n >= HARD_CAP) throw new Error(`RentCast cap ${HARD_CAP} reached; refusing`);
     u.n += 1;                           // count the ATTEMPT before the request, not only 200s
     writeFileSync(FILE, JSON.stringify(u));
   }
   ```
   It is a lifetime cap with no monthly reset, because billing runs on the anniversary of activation and a calendar-month reset could under-count.
   Call `reserve()` immediately before every `fetch`. Do not retry or loop on failure, and do not paginate beyond the planned queries. Support a `--dry-run` that prints the planned URLs and exits without calling. Cover it with a unit test that the 11th call throws.
3. **Cross-check against RentCast's own counter.** Before and after the run, read the "requests this billing period" figure on the API dashboard (billing doc: "You can view your API usage … on your API dashboard"). The local file only sees this machine, so the dashboard is the source of truth. Billing runs on the anniversary of activation, not the calendar month.
4. **Don't publish the raw snapshot.** RentCast terms §2(iii) require "commercially reasonable measures" against others scraping the data through your apps. Options, in order of simplicity: (a) keep `data/rentcast-snapshot.json` out of a public repo (private repo, or `.gitignore` plus `vercel deploy --prebuilt`), shipping the repo with a synthetic fixture and the script; (b) trim to the fields homefit uses and cap each tool response (e.g. top 10 results); (c) strip `listingAgent`/`listingOffice` contacts at ingest (03 §4.6).
5. **Then revoke.** After the last successful fetch, delete or regenerate the API key in the RentCast dashboard. Optionally cancel the subscription; the billing doc says cancellation takes effect at period end and any accrued overage is charged then. With no key and no deployed code that calls the API, there is nothing left to bill.
6. **Fail closed at runtime.** Add a test or lint step that fails the build if `api.rentcast.io` or `X-Api-Key` appears under the server's `src/` (runtime) directory, and keep `defaultSource` as the labeled demo source whenever the snapshot is missing.

Residual risk, stated plainly: a card may be on file (unverified), and RentCast's server will not stop an over-limit request. If the cap in step 2 holds, the maximum is 10 calls. That is 20% of the free quota, so $0.

## 5. What to tell reviewers (README text, edit to match the final choice)

> **Data.** homefit searches a **snapshot** of real US listings (Austin, TX and the SF Peninsula; sale and rental) fetched once on `<date>` from the RentCast API using `<N>` calls, plus a labeled synthetic demo set used as fallback. Every search receipt shows which source and date it came from. The deployed server makes **no listing-API calls at request time and holds no API key**, so ChatGPT traffic can't incur API charges. RentCast's free plan has no hard cap and bills $0.20 per request beyond 50 a month, so the fetch script enforces a hard in-code limit of 10 calls (`scripts/quota-guard.ts`, unit-tested) and the key was revoked after the fetch.
> **Not scraped.** Zillow, Redfin, Realtor.com, Apartments.com and Craigslist prohibit automated collection in their terms, so homefit does not scrape them.
> **Limits.** The snapshot is a sample of the most recently seen listings, not a full metro. RentCast listings include no photos, descriptions or pet/yard/laundry fields, so the receipt marks those criteria "not stated" instead of guessing. Agent names, phones and emails are stripped. Listings may be stale, so verify with the listing agent. Market context (if included) comes from `<HUD FMR FY2027 / Zillow Research (ZORI) / Redfin Data Center>`, used with attribution (HUD: "This product uses the HUD User Data API but is not endorsed or certified by HUD User" if the API is used; Zillow: "Data Provided by Zillow Group"; Redfin: non-commercial use, attribution to Redfin).
> **Fair Housing.** (keep the existing guardrail text.)

## 6. What I did not verify

- Whether RentCast's Developer plan asks for a card at sign-up (needs the sign-up flow).
- Whether Vercel IPs get blocked by any of these sites. I made no listing-page requests.
- Redfin "Download All" actually working today. Only help text and third-party posts dated Oct–Dec 2026 say so.
- Apartments.com's current terms (read via search summary only), the 3Taps opinion text, the date the CoStar/Xceligent judgment was entered, and Redfin/Realtor.com blocking vendors (third-party claims).
- Licences of Zillow Research CSVs and the SF assessor dataset. The pages gave none or could not be opened.
- Freddie Mac HomeSteps, VA, USDA REO sites, and county portals other than the SF example.
- Anything that would need contacting a vendor (for example RentCast's one-time support credit), which was out of bounds.
