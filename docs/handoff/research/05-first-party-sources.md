# 05 — First-party listing sources (property-management platforms and builders): feasibility

Checked Thu Dec 10, 2026, 1:00–1:20 PM PT. Builds on `03-real-data.md` (RentCast) and `04-real-data-options.md` (portals, scraping law).
Rules followed: no sign-ups, no spend, no contact with anyone. Every request I made is listed in §7: robots.txt files, public terms pages, and **at most one single page fetch per platform or builder** (plus one Buildium XML fetch). No crawling. Raw copies are in `/workspace/homefit-research/raw05/` (they contain public ads, including leasing-office phones, so don't commit that folder).
**UNVERIFIED** marks anything I could not confirm from a page I read. **(search summary)** marks claims that rest only on a search-engine summary, not a page I read.
Not legal advice.

---

## 1. Recommendation (read first)

**The "HiringCafe model" works for rentals only, and only partly. Builders are not a safe source.**

HiringCafe works because applicant-tracking systems expose public, documented job-board feeds meant for syndication. The closest rental equivalent I found is **Buildium's public rental XML feed**. Everything else is either a scraped HTML page, a paid partner API, or behind a bot wall.

| Source | Feed or page behind it? | Anti-bot (from this box) | Terms on automation | Verdict |
|---|---|---|---|---|
| **Buildium** (`<sub>.managebuilding.com`) | **Yes: documented public MITS XML feed** (`/Resident/PublicPages/XMLRentals.ashx`). One fetch returned HTTP 200 and 9 properties. It includes pet policy, amenities (e.g. "Fenced yard"), deposit, long description and photo URLs. | None seen. HTTP 200. | No robots.txt (404). Its Terms of Use are for managers and owners, and contain no visitor scraping clause. Public-visitor terms **UNVERIFIED**. | **Best first-party candidate.** Low-to-moderate risk if used as a small snapshot with link-out. |
| **AppFolio** (`<sub>.appfolio.com/listings`) | No JSON API. The HTML page embeds a `googleMap.markers` JSON array (lat/lng, rent, beds/baths, photo URL) and cards with amenities, appliances, utilities and **pet policy**. | None seen. HTTP 200. | robots.txt: `Allow: /listings$`, `Crawl-delay: 10`, `Disallow: /`. **But its listing-site Terms (§(ix)) ban "any robot, spider, or other automated device, process or means to access, retrieve, scrape or index any portion of the Services".** | **Gray.** robots allows it; the terms forbid it. Usable only as a tiny, polite, one-off snapshot, and Jordi should decide knowingly. |
| **RentCafe / Yardi** | The real feed (`api.rentcafe.com`) needs a vendor token and a paid agreement. | **Cloudflare managed challenge, HTTP 403.** Even robots.txt was blocked. | Yardi's API terms: data goes to "Common Clients" only. | **No.** |
| **Entrata** (ProspectPortal) | API needs credentials. | **Cloudflare challenge, HTTP 403** on the property site and its robots.txt. | Entrata website terms ban robots, spiders and scrapers. | **No.** |
| **RealPage** | No public listing endpoint found. | Not tested beyond robots.txt (200). | Website terms ban robots, spiders and scraping. | **No.** |
| **Rent Manager** | No public listing page or endpoint found. Listings are pushed to ILS sites or custom websites. | n/a | UNVERIFIED | **No.** |
| **Lennar** | Page embeds Apollo state with 50 homesites per page (price, beds, baths, sqft, address, status incl. move-in ready). | Cloudflare present, HTTP 200. | **Terms ban "automated methods including … AI agents … screen and database scraping, spiders, bots, robots, or crawlers".** | **No.** Explicit ban. |
| **Pulte** | HTML with community data. | HTTP 200. | **Terms ban "any automated system … 'robots,' 'spiders,' or 'offline readers'".** | **No.** |
| **KB Home**, **Toll Brothers**, **D.R. Horton** | Community-level data in the page (Toll embeds communities with a "from" price and lat/lon). | HTTP 200. | KB and Toll: no scraping clause found, but copyright terms bar copying or re-use. D.R. Horton's terms: **not located**. | **No for ingest.** Link out only. |
| **Brokerage IDX pages** | n/a | n/a | Off-limits to a non-broker (§4). | **No.** |

**What I'd do by Friday**
1. **Keep 04's plan #1 as the backbone: the RentCast snapshot, plus the labeled demo fallback.** It is the only source that is legally clean, covers both rent and sale, and has no bot risk.
2. **Optional rental add-on (3–4 hours): a small Buildium XML snapshot for Austin**, run from Jordi's laptop, not from Vercel, with a polite manifest of about 10 managers and one request each. It adds what RentCast lacks: **pets, fenced yard and other amenities, long descriptions, deposits, and photo URLs.** Use it to show the app handling "stated" criteria honestly.
3. **Skip AppFolio unless Jordi accepts the terms conflict.** If he does, cap it at about 10 managers per metro, one request each, honor the 10-second crawl delay, run it once, and don't redistribute the raw HTML.
4. **Do not touch builders, RentCafe, Entrata, RealPage or Rent Manager.**
5. **Photos:** don't copy them. Link out, or hotlink a handful of thumbnails with an attribution line (§5). If in doubt, ship no photos; the app works without them.
6. **Keep the in-code call counter and key revocation from 04 §4 for RentCast.** The first-party feeds have no billing risk, only the terms risk above.

**Compared with RentCast:**

| | RentCast snapshot | Buildium XML add-on | AppFolio pages |
|---|---|---|---|
| Coverage | Nationwide, sale and rent, up to 500 per call | Only managers who use Buildium, found by hand. Skews to small and mid landlords and single-family. | Same limit, for AppFolio managers. |
| Fields | No pets, amenities, photos or description | Pets, amenities, description, deposit, photos, structure type, year built. **No lat/lng** (geocode with a free service). | Amenities, appliances, utilities, pet policy, lat/lng, one photo. Description truncated. |
| Legal | Explicit licence, no attribution required | Documented public feed. No visitor terms found. UNVERIFIED. | robots yes, terms no. |
| Cost / risk | $0 if capped. Card unverified. | $0. No account. | $0. No account. |
| Time | About 2 hours | About 3–4 hours incl. parser and geocoding | About 3–4 hours |

---

## 2. Rental platforms, one by one

### 2.1 AppFolio

- **URL pattern:** `https://<company>.appfolio.com/listings` (also `/listings/listings`, `/listings/detail/<uuid>`). I fetched `https://apg.appfolio.com/listings` once: **HTTP 200**, 82 KB, `server: appfolio`, no challenge page.
- **robots.txt** (fetched from `https://apg.appfolio.com/robots.txt`, HTTP 200). It applies to every `*.appfolio.com` tenant site:
  ```
  User-agent: *
  Crawl-delay: 10
  Allow: /listings$
  Allow: /listings/listings
  Allow: /listings/javascript
  ...
  Disallow: /
  ```
  So the index page is allowed with a 10-second delay, and detail pages (`/listings/detail/…`) are disallowed. The marketing site `www.appfolio.com/robots.txt` is unrelated (`Disallow: /lp/`).
- **Terms:** [AppFolio Property Manager Websites Terms of Service, last updated Feb 24, 2021](https://www.appfolio.com/terms/listings), the terms for "real property advertising and listings". They say you may not "(ix) use any robot, spider, or other automated device, process or means to access, retrieve, scrape or index any portion of the Services; or (x) reformat or frame any portion of the Services" and may not "commercially exploit … make the Services or any Content available to any third party". **robots.txt and the terms point opposite ways.** The terms are the binding text; see 04 §3.1 for how contract claims fare (hiQ).
- **Behind the page:** no JSON API. The HTML contains `window.googleMap = new GoogleMap({ markers: [{"latitude":…,"longitude":…,"address":…,"default_photo_url":…,"rent_range":"$4,950","unit_specs":"3 bd, 2 ba, 1,300 Sq. Ft.","listing_id":206,"detail_page_url":…}] })`. Each card in the HTML also had **amenities, "Utilities Included", appliances and "Pet Policy: Cats allowed, Small dogs allowed"** for the listing I read, plus "Cats Allowed" and "Dogs Allowed" filters. 9 cards on the sample page. Photos are on `images.cdn.appfolio.com`. Pagination: UNVERIFIED (no page link in the HTML I saw).
- **Anti-bot:** none observed from this datacenter IP.
- **Finding many companies in a metro:** AppFolio publishes no directory. Per third-party scraper docs, there is "no national 'search by city' input — AppFolio does not publish a public directory of tenant hosts" and one tool ships "~2,760 `{tenant}.appfolio.com/listings` URLs mined from Common Crawl" ([Apify actor docs](https://apify.com/memo23/appfolio-scraper/api), vendor claim, not verified). Practical routes:
  - **Search engine queries.** `"appfolio.com/listings" Austin TX` returned `austinpmg`, `baymanagementgroupaustin`, `theleafgroup`. `appfolio.com/listings San Francisco OR "Palo Alto" OR "San Mateo"` returned `baypropertygroup`, `rentwise`, `capitalrg`, `orvick`, `twobliving`. I got these from a search tool, not by crawling.
  - **Management companies' own websites** that link to `*.appfolio.com`.
  - Certificate-transparency search is probably useless if the tenants sit under a wildcard certificate. UNVERIFIED; not tried.

### 2.2 Buildium

- **URL pattern:** `https://<subdomain>.managebuilding.com/Resident/public/rentals`.
- **Fetch results (single polite fetches):** the rentals page returned **HTTP 200**, 117 KB, no challenge. `robots.txt` on `partners.managebuilding.com` returned **404**, meaning no rules published. The robots.txt on `www.buildium.com` only covers the marketing site (`Disallow: /wp-admin/`).
- **Feed behind it: yes.** Buildium's help article ["Rental listings in XML"](https://help.buildium.com/hc/s/article/Rental-listings-in-XML-1557493000864) documents `http://yoursubdomain.managebuilding.com/Resident/PublicPages/XMLRentals.ashx` (active only) and `?listings=all` (incl. inactive). It says the XML "complies with the MITS Property Marketing 3.0 schema" and recommends "access the data once a day". **I fetched `https://partners.managebuilding.com/Resident/PublicPages/XMLRentals.ashx` once: HTTP 200, `application/xml`, 108 KB, 9 properties, no authentication.**
- **Fields in the XML** (counted from the real response): `MarketingName`, address, city, state, ZIP, `LongDescription`, `Floorplan` with beds/baths/`SquareFeet`/`MarketRent`/`EffectiveRent`/`Deposit`, `YearBuilt`, `StructureType`, **`Pet` policy** (e.g. `Pet Allowed="true"` with Cat and Dog types), **`Amenity` list** (e.g. "Fenced yard", "High speed internet"), `File … Src` photo URLs (201 photo entries across 9 properties), `FloorplanAvailabilityURL` (link back to the listing), leasing office phone/email. **No latitude/longitude**, so a geocoder is needed.
- **Terms:** [Buildium Terms of Use, updated Oct 5, 2026](https://www.buildium.com/terms-of-use/) govern "each Owner's access to and use of the Services". I found no visitor-facing scraping clause, and the file mentions "Website Terms" only as a link I did not follow. **Public-visitor terms: UNVERIFIED.** The TOU says owner data (photos, availability, amenities) is the manager's: managers authorize "transmission, display or publication of Property floor plans, rents, … photographs, and all other advertising content to Internet listing services or to any other third-party services providers specified by Owner in writing". That makes the manager the rights-holder, so reuse beyond what the feed is for is a gray area, not a clear grant.
- **Finding managers in a metro:** no directory. Search queries work: `managebuilding.com Resident public rentals Austin TX` returned `chlrentals`, `austara`, `spmgaustin`, `1836realty`, `mbmproperties` (all `*.managebuilding.com`). One third-party actor handles AppFolio and Buildium together ([steadyscrape](https://apify.com/steadyscrape/appfolio-rentals-scraper), vendor claim).

### 2.3 RentCafe / Yardi

- `robots.txt` on `www.yardi.com`: **HTTP 403, Cloudflare "Just a moment…" challenge**. `www.rentcafe.com/robots.txt`: HTTP 200. Relevant lines: `Disallow: /details/`, `Disallow: /search/`, `Disallow: /feeds/`, `Disallow: /apartmentsforrent/searchlisting.aspx`, `Disallow: /*.ashx`, `Disallow: */photogallery.aspx`.
- Property pages are `*.securecafe.com`. A single fetch of `https://1010waughapartments.securecafe.com/onlineleasing/…/availableunits.aspx` and of its `/robots.txt` both returned **HTTP 403, `server: cloudflare`, "Just a moment…"**.
- API: `api.rentcafe.com/rentcafeapi.aspx` needs an `apiToken` and an access agreement (Yardi docs mirror, [readkong](https://www.readkong.com/page/rentcafe-web-service-api-reference-guide-ascorporate-6264112)). Yardi's [RentCafe API Access Terms of Use](https://resources.yardi.com/legal/rc-api-tou/) limit use to "permitting Common Clients to automate the exchange of data … Company may not provide Common Client Data to any third parties".
- `www.rentcafe.com/terms-of-use/` returned 403, so the website terms are **UNVERIFIED**.
- **Verdict: not accessible.**

### 2.4 Entrata

- ProspectPortal sites are `*.prospectportal.com` (example from a search result: `alexanon8thapartments.prospectportal.com`). A single fetch of that site's `/` and `/robots.txt` both returned **HTTP 403, Cloudflare challenge**.
- `www.entrata.com/robots.txt`: `User-agent: *` / `Disallow: /drafts/` (marketing site only).
- [Entrata Website Terms of Use](https://www.entrata.com/terms-of-use) (marketing-site terms; I could not confirm they cover ProspectPortal sites): you may not "use any robot, spider, scraper or other automated means or interface not provided by us to access the Site or extract data".
- Entrata's API docs (`getMitsPropertyUnits`, `getPropertyUnits`) require property IDs and credentials ([docs](https://ach.entrata.com/api/v1/documentation/getMitsPropertyUnits)).
- **Verdict: not accessible.**

### 2.5 RealPage

- `www.realpage.com/robots.txt` (HTTP 200): `Disallow: /search`, `Disallow: /*/tel:`.
- [RealPage Terms of Use, updated Aug 6, 2024](https://www.realpage.com/legal/terms-of-use/): no one may "Use any robot, spider, crawler, deep-links, data-mining, data-gathering, extraction tool, or other automatic device or manual process to monitor, copy, harvest, gather or 'scrape' any portion of the Website or Content".
- No public tenant-listing page or endpoint found. Not tested beyond robots.txt.
- **Verdict: no.**

### 2.6 Rent Manager

- `www.rentmanager.com/robots.txt` (HTTP 200): only internal paths (`/appsuitedoc/`, `/rmservice/`, `/wds/`, `*.pdf$`…). It's the vendor's marketing site.
- Its marketing page says managers "push your unit and property information directly from your database onto the industry's major ILS platforms", and its customers use custom websites ([rentmanager.com](https://www.rentmanager.com/), [custom sites](https://www.rentmanager.com/websites/)). I found **no standard public listing URL or feed.**
- I could not find the vendor's website terms (`/terms-of-use/` returned 404). **UNVERIFIED.**
- **Verdict: not feasible in a day.**

---

## 3. Homes for sale: builder inventory pages

One fetch of a metro page each, from this box. All returned HTTP 200.

| Builder | robots.txt (quoted) | Page fetched | Data on the page | Terms on automation |
|---|---|---|---|---|
| **Lennar** | `User-Agent: *` then only `Disallow: /new-homes/*/included`, `/nearby-places`, `/faq`, `/services`, `/amenities`, `/nearby-schools`, `/walkthrough`, `/schedule-tour`, `/brochure`, `/episerver` | `/new-homes/texas/austin` redirected to `/new-homes/texas/austin-central-texas`, 595 KB, Cloudflare in front, no challenge | `__NEXT_DATA__` with Apollo state: **50 homesite records per page** with address, beds, baths, half-baths, sqft, price, was-price, status (e.g. `MOVE_IN_READY`), lot id, plan, image | [Terms](https://www.lennar.com/termsandconditions): users may not "(xvi) access, copy, or download from the Sites using automated methods including, but not limited to, AI agents, false or fictional identity registration, screen and database scraping, spiders, bots, robots, or crawlers". **Explicit ban.** |
| **D.R. Horton** | `User-agent: *` with a long list including `Disallow: /Inventory`, `/community-finder`, `/browse`, `/scanner` | `/texas/austin`, 101 KB, Cloudflare, no challenge | Only `Place`/`WebPage`/`BreadcrumbList` JSON-LD. No home-level data seen. | I could not locate its terms page (`/legal`, `/terms-of-use` redirect to the homepage). A search summary says its public terms bar reproducing site content but "do not expressly ban robots" **(search summary, UNVERIFIED)**. |
| **Pulte** | `User-agent: *` with `Disallow: /search`, `/sitecore/content/`, `/ratings-detail-list`; `AspiegelBot` and `PetalBot` fully disallowed | `/homes/texas/austin`, 1.7 MB | Large HTML with community and quick-move-in references. JSON-LD only for breadcrumbs. | [Terms of Use, last updated Oct 2026](https://www.pulte.com/legal/terms-of-use): users may not use "any automated system, including, without limitation, 'robots,' 'spiders,' or 'offline readers,' to access content or systems of PulteGroup". |
| **KB Home** | `User-agent: *` / `Allow: /` | `/new-homes-austin`, 1.4 MB, Cloudflare, no challenge | Community and "homesite" references (121 mentions) in the page. Home-level fields not confirmed. | [Terms](https://www.kbhome.com/terms): no scraping clause found. §8: "No Content from this Site may be copied, reproduced, republished, uploaded, posted, transmitted or distributed in any way, except that the User may display and … download or print portions of the Content … solely for the User's own non-commercial use". |
| **Toll Brothers** | `User-agent: *` includes `Disallow: /new-homes`, `Disallow: /luxury-homes-for-sale/*/siteplans/*`; many named crawlers fully disallowed | `/luxury-homes-for-sale/Texas/Austin` redirected to `/luxury-homes/Texas`, 1.2 MB, CloudFront | `__NEXT_DATA__` with community cards (price-from, lat/lon, images) and plan data. **Community level**, not individual homes. | [Legal Statement](https://www.tollbrothers.com/legal): "we retain copyright on all text and graphic images … you MAY NOT: distribute the text or graphics to others without the express written permission of Toll Brothers; 'mirror' or include this information on your own server … or re-use the text or graphics". No scraping clause found. |

**Reading it:**
- Lennar has the richest structured data and the clearest ban, including "AI agents". Pulte bans robots outright. Both are out.
- KB and Toll lack a robots/scraping clause, but their copyright terms still forbid re-publishing the content. Toll's robots also disallows `/new-homes`. A ChatGPT app that re-displays their inventory is the re-use those clauses forbid.
- Builder inventory is mostly new construction. It would not give homefit "homes for sale" across the board, and builders don't cover resale.
- I did not test whether a Vercel IP would be challenged. This box's datacenter IP was not challenged by the five builders, and was challenged by Cloudflare on RentCafe and Entrata property sites. Don't read the builder results as permission.

---

## 4. Are brokerage IDX pages off-limits to a non-broker?

**Yes, in practice.** Sources:
- **NAR's IDX policy** (the national model): "The IDX policy gives MLS participants the ability to authorize limited electronic display of their listings by other participants." Displays "means displays on participants' public websites and displays using applications for mobile devices that participants control", and "All displays of IDX listings must also be under the actual and apparent control of the participant, and must be presented to the public as being the participant's display." ([NAR IDX policy PDF](https://www.nar.realtor/sites/default/files/migration_files/policies/2014/Internet-Data-Exchange-IDX-Policy.pdf), I read it; [NAR IDX page](https://www.nar.realtor/about-nar/policies/internet-data-exchange-idx).) A non-broker app is not a participant's display.
- **Bridge Interactive** (feed platform): "Access to the Bridge platform is typically initiated by the data owner … all access is at their discretion" ([Bridge docs](https://www.bridgedataoutput.com/docs/platform/Dashboard/registration)).
- **A real IDX site's own notice** (reproduced inside Redfin's terms, Triad MLS): "IDX information is provided exclusively for personal, non-commercial use … This site will be monitored for 'scraping' and any use of search facilities of data on the site other than by potential buyers/sellers is prohibited." ([Redfin terms](https://www.redfin.com/about/terms-of-use), raw `raw04/redfin_terms.txt` line 2223.)
- A local MLS's IDX rules (e.g. Bay East) say listing data may be retransmitted only to participants and their staff **(search summary, [bayeast.org](https://bayeast.org/wp-content/uploads/IDX-Rules_06_16_2026.pdf))**.

So brokerage IDX pages are covered by MLS licence terms, not just by the broker's own site terms. Scraping one is scraping MLS-licensed data.

---

## 5. Photos, attribution, rate limits, caching

### Photos

- **Copying is the dangerous path.** Photos are copyrighted by the photographer or the manager. 04 §3.1 covers the money: CoStar v. Xceligent (a $500M judgment over ~40,000 images, per CoStar's counsel) and CoStar v. Zillow (open, W.D. Wash. 2:25-cv-02591, 50,000+ photos alleged).
- **Hotlinking** (the photo stays on the manager's CDN; your widget loads it) is less clear-cut than people think.
  - The old "server test" (Perfect 10) says inline linking isn't a display by you.
  - Later courts rejected it for embedded content: *Goldman v. Breitbart* (2018) and *Nicklen v. Sinclair* (S.D.N.Y. 2021). A 2026 Fifth Circuit case also rejected the server test, but held the defendant did not "transmit" the plaintiff's content because it only pointed browsers at the plaintiff's server ([Emmerich v. Particle Media, 5th Cir. 2026](https://law.justia.com/cases/federal/appellate-courts/ca5/25-60550/25-60550-2026-08-27.html)). **All from a search summary; I did not read the opinions.** The law differs by circuit and is unsettled.
  - AppFolio's terms also bar you to "reformat or frame any portion of the Services".
- **Practical rule for the take-home:**
  1. Best: **no photos**, or a "View photos on the manager's site" link. The app already has a no-photo layout (03).
  2. Acceptable: **hotlink at most one thumbnail per listing**, with the manager name and a link to the source listing beside it. Never copy images to your server or Vercel Blob, and never cache them.
  3. If you hotlink, the widget must declare the image host. The MCP Apps spec says to list each origin in `_meta.ui.csp.resourceDomains`, which maps to the CSP `img-src` ([McpUiResourceCsp](https://apps.extensions.modelcontextprotocol.io/api/interfaces/app.McpUiResourceCsp.html)). Hosts seen: `images.cdn.appfolio.com`, and `<sub>.managebuilding.com` for Buildium. If a host later returns 403 for hotlinking, the card must degrade gracefully.
- Builders' photos: do not use.

### Attribution

- No platform I read requires a specific attribution line for a third-party app (the terms I read don't grant reuse at all, so none is needed for permission). Attribute anyway, as good practice and as a hedge: **"Listing provided by `<manager>` on `<platform>` · fetched `<date>` · View original"** with a link to the listing's own URL (AppFolio detail URL or Buildium `FloorplanAvailabilityURL`). Don't use the platform logos (AppFolio's terms forbid using its marks; RentCast's own terms need written consent for its logos, per 03).
- Show the leasing office contact only as a link to the source page. Phones and emails exist in the XML, but I would not republish them in the chat card (privacy judgment, consistent with 03 §4.6).

### Rate limits and politeness

- AppFolio: `Crawl-delay: 10` in robots.txt. About 10 managers × 1 page = about 100 seconds. Buildium: "access the data once a day" is the vendor's own advice for the XML.
- A one-off script with a manifest of manager hosts, a 10–15 second delay between requests, an identifying `User-Agent`, honoring 403/429 by stopping, no retries and no parallelism. Same hard-cap pattern as 04 §4 (a counter file refusing after N requests).
- Run it from **Jordi's laptop**, not from Vercel, so ChatGPT traffic can never trigger fetches.

### Caching

- Snapshot to JSON, with `asOf`, source host and original URL on every record. Daily at most. Drop records not seen in the latest snapshot. Show the age in the receipt.
- As with RentCast (04 §4.4): don't publish the raw snapshot in a public repo. Cap tool results to about 10 per search.
- Never serve the manager's full-resolution photos from your own storage.

---

## 6. Honest comparison and decision

| | RentCast snapshot (04 #1) | Buildium XML add-on | AppFolio pages | Builders |
|---|---|---|---|---|
| Works by Friday | Yes | Yes | Yes | Technically yes |
| $0, no auto-charge | Yes with the cap | Yes | Yes | Yes |
| Legal enough for a hiring take-home | **Yes (licence)** | Probably (documented feed, no visitor terms found; UNVERIFIED) | **No clean answer** (terms vs robots) | **No** (Lennar/Pulte explicit; others copyright) |
| Feels good in ChatGPT | OK (no photos) | **Better** (pets, amenities, descriptions) | Better (pets, laundry, appliances) | Good, but off-limits |
| Sale + rent | Both | Rent only | Rent only | Sale only |

**Decision:**
- If time is short, **do nothing beyond 04's plan.** First-party sources add risk and bot-wall surprises, and they don't give you a metro-wide inventory.
- If there are a few spare hours, **add Buildium XML for Austin** and one more metro, label it "listing feed published by the manager", and keep it clearly separate from RentCast in the receipt.
- A good README line: "Where a property manager publishes a public, documented rental feed (Buildium's MITS XML), homefit reads it once, politely, and links back to the manager's listing. We do not scrape portals or builder sites."

---

## 7. What I requested (complete list) and what I did not verify

**Requests made from this box, Dec 10, 2026, about 1:00–1:20 PM PT:**
- robots.txt: `www.{appfolio,rentcafe,yardi,entrata,realpage,buildium,rentmanager}.com`, `www.{lennar,drhorton,pulte,kbhome,tollbrothers}.com`, `apg.appfolio.com`, `partners.managebuilding.com`, `1010waughapartments.securecafe.com`, `alexanon8thapartments.prospectportal.com`.
- One page fetch each: `apg.appfolio.com/listings` (200), `partners.managebuilding.com/Resident/Public/Rentals` (200), `partners.managebuilding.com/Resident/PublicPages/XMLRentals.ashx` (200), one `securecafe.com` page (403), `alexanon8thapartments.prospectportal.com/` (403), and one metro page for each of the 5 builders (all 200).
- Public terms/help pages for AppFolio, Buildium, Entrata, RealPage, Yardi API, Lennar, KB, Toll, Pulte, NAR.
- No pagination, no detail pages, no repeat fetches.

**Not verified:**
- Buildium public-visitor website terms, and whether the XML feed is meant for third-party aggregators (the help article describes it for the manager's own website).
- Whether AppFolio pagination and `/listings/listings` work as I assume.
- Whether Vercel IPs would be challenged by AppFolio or Buildium. I tested only this box's IP.
- RentCafe and Rent Manager website terms; D.R. Horton's terms; Entrata's ProspectPortal terms.
- Photo-hotlinking case law (search summary only).
- How many managers per metro use Buildium or AppFolio. Search results show several for Austin and the SF Peninsula, but I did not count them.
- Whether GDPR-style or state privacy rules apply to the leasing contacts in the XML (I'd just not republish them).
- The HiringCafe comparison itself: I did not research HiringCafe or applicant-tracking feeds. The analogy is my framing.
