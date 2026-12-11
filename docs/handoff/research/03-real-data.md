# 03 — Real listing data for homefit

Checked Thu Dec 10, 2026 (America/Los_Angeles). Research only: no account created, no key, no spend.
Raw copies of every page quoted are in `/workspace/homefit-research/raw/`.
"UNVERIFIED" marks anything a public page did not state outright.

## TL;DR

- **Recommend RentCast**, but as a **snapshot source, not a live per-search source**. One call returns up to 500 listings, so ~4 calls refresh both metros (Austin + SF Peninsula, rent + buy). That fits the 50/month free quota with room to spare.
- **Free plan exists:** "Developer", $0/month, **50 requests/month**.
- **Overage auto-charges:** $0.20 per request over 50 on the Developer plan. There is **no hard cap and no way to turn overages off**. The cap has to be in our code.
- **Card at sign-up: UNVERIFIED.** No public page says one way or the other. The docs say the payment method is charged for the first month "unless you've selected the free Developer plan", and the Developer plan bills overages. That strongly implies a payment method sits on file. Assume a card may be asked for.
- **Licence is friendly:** storing, displaying and distributing the data in a public app is explicitly allowed, and **no attribution is required**.
- **Biggest product gap:** listings have **no photos, no description text, no amenities and no pet policy**. Most receipt tags degrade to "not stated" unless we also pull county-record `features` from `/properties`.

## 1. RentCast API

Sources:
- P = https://www.rentcast.io/api (pricing and FAQ)
- B = https://developers.rentcast.io/reference/billing-and-pricing (page updatedAt 2026-08-24)
- G = https://developers.rentcast.io/reference/getting-started-guide (updatedAt 2026-08-14)
- S = https://developers.rentcast.io/reference/sale-listings
- R = https://developers.rentcast.io/reference/rental-listings-long-term
- LS = https://developers.rentcast.io/reference/property-listings-schema
- Q = https://developers.rentcast.io/reference/search-queries (updatedAt 2026-08-15)
- PG = https://developers.rentcast.io/reference/pagination (updatedAt 2026-08-12)
- RL = https://developers.rentcast.io/reference/rate-limits
- T = https://www.rentcast.io/terms-api (API Terms of Use)
- I = https://developers.rentcast.io/reference/introduction

All were checked Dec 10, 2026.

### Plans and billing

| Plan | $/mo | Included requests | Overage |
|---|---|---|---|
| Developer | $0 | 50 | $0.20 / request |
| Foundation | $74 | 1,000 | $0.06 |
| Growth | $199 | 5,000 | $0.03 |
| Scale | $449 | 25,000 | $0.015 |

Source: P, table "Transparent Pricing for Any Budget".

- **Overage is automatic.** B: "Once you reach your monthly request limit, you will be charged the overage fee for each additional request." B FAQ: "We do not currently support hard usage caps or automatic API request blocking when you reach your current plan's monthly request limit." The only warnings are emails at 85% and 100% of the quota. T §13.2: overage is billed at renewal, or immediately once it reaches $500.
- **Only HTTP 200s count.** B: "You will also not be billed for requests that return an error (a status code other than 200)." Each request counts once, however much data it returns.
- **Subscription needed even on free.** B: "An active API subscription is required to make requests to our API and to activate your API keys." G: "click Select Plan on the API dashboard page." T §13.1: "Access to the RentCast API requires an active, recurring, auto-renewing subscription."
- **Card on file: UNVERIFIED.** B: "your payment method will be charged for the first month of usage at that time, unless you've selected the free Developer plan." That doesn't say whether a card is collected for the Developer plan. Because the Developer plan bills $0.20 overages, a payment method is probably required or at least prompted for. Confirming this means opening the sign-up flow, which we didn't do. A third-party index (skeletonkey.run, checked 2026-10-25) also lists "Card required: —" (unknown).
- **Quota resets** at the end of each billing period, and unused requests don't roll over (B).
- **No refunds.** T §13.6: "All Subscription charges and Overage Charges shall be final". You are also "liable for all … Overage Charges incurred for any calls … that reference your API Key, whether such calls are authorized or unauthorized." A leaked key is Jordi's bill.
- **No multi-account pooling.** T §2: "You shall not create or use multiple accounts … for the purpose of circumventing the usage limits of any free Subscription."
- **Extra test credit.** B says support "can add a credit to your account to facilitate additional API testing or development as a one-time courtesy". That would mean emailing support@rentcast.io. Not done, since contacting outside parties isn't allowed.

### Endpoints

- `GET https://api.rentcast.io/v1/listings/sale`, plus a "Sale Listing by Id" endpoint (listed in developers.rentcast.io/llms.txt; path `/v1/listings/sale/{id}` UNVERIFIED) (S)
- `GET https://api.rentcast.io/v1/listings/rental/long-term`, plus "Rental Listing by Id" (path `/v1/listings/rental/long-term/{id}` UNVERIFIED) (R)
- Auth: header `X-Api-Key` (G).
- Related: `GET /v1/properties` returns county-record property data, including `features` (see §3). Each call is also one billable request.

### Search params (same set on sale and rental, per S and R)

- **Location:** `address` (+`radius`), `city` + `state` (case-sensitive), `zipCode`, `latitude`/`longitude` + `radius` (miles, max 100).
- **Filters:** `propertyType` (`Single Family|Condo|Townhouse|Manufactured|Multi-Family|Apartment|Land`), `bedrooms` (0 = studio), `bathrooms`, `squareFootage`, `lotSize`, `yearBuilt`, `price`, `status` (`Active` default | `Inactive`), `daysOld`.
- **Multiple values and ranges (Q):** use `|` for multiple values (`bedrooms=2|3`). Use `min:max` for ranges, with `*` for an open end (`price=1200:*`, `bedrooms=2:*`).
- **Not available as filters:** pets, yard, laundry, parking, HOA, amenities, keywords.

### Pagination and limits

- `limit` runs from 1 to 500 (default 50), plus `offset`. `includeTotalCount=true` returns the total in the `X-Total-Count` header (S, PG).
- Results are sorted by `lastSeenDate`, newest first (S).
- **Rate limit:** a hard 20 requests per second per key on every plan, with a 429 `auth/rate-limit-exceeded` over that (RL).

### Fields returned (both sale and rental, per LS)

Fields: `id`, `formattedAddress`, `addressLine1/2`, `city`, `state`, `zipCode`, `county`, `latitude`, `longitude`, `propertyType`, `bedrooms`, `bathrooms`, `squareFootage`, `lotSize`, `yearBuilt`, `hoa.fee` (monthly), `status`, `price` (list price or monthly rent), `listingType` (Standard / New Construction / Foreclosure / Short Sale), `listedDate`, `removedDate`, `createdDate`, `lastSeenDate`, `daysOnMarket`, `mlsName`, `mlsNumber`, `listingAgent{name,phone,email,website}`, `listingOffice{…}`, `builder{…}`, `history{date→entry}`.

Requested fields, checked against the schema:

| Asked for | In schema? |
|---|---|
| price, beds, baths, sqft, address, lat/lng | yes |
| HOA | yes (`hoa.fee`) |
| listing date | yes (`listedDate`) |
| status | yes |
| photos | **no** field in the listings schema |
| description / remarks text | **no** |
| pet policy, amenities, laundry, parking | **no** |

Every field may be missing on any given record, since field fill rates aren't published (fill rate UNVERIFIED).

### Terms (T, API Terms of Use)

- **Caching and storing allowed.** §1 grants the right to "use and/or store the API Data" and "(vi) to incorporate and store the API Data within your systems or applications". There's no TTL or refresh requirement in the terms.
- **Display in a third-party app allowed.** §1(iv): "to sublicense, disclose, display, resell and distribute the API Data to third parties, including through publicly accessible, commercial or paid applications". §1(v) explicitly covers "artificial intelligence … assistants and agents".
- **Attribution not required.** T §3.4: "neither use of the RentCast API nor use of the API Data requires attribution or disclosure that the data originated from the RentCast API". RentCast trademarks need written consent, or approved logos supplied by RentCast. P and I say the same.
- **Our obligations:**
  - Don't let others scrape the data through our app, and use "commercially reasonable measures to prevent such activities" (§2(iii)).
  - Follow consumer-reporting and solicitation laws (§2(ii)).
  - We're responsible for third-party claims (§3.5, §12).
  - The data is provided "as is" with no accuracy guarantee.
- **Privacy note (our judgment, not a RentCast rule):** listings carry agent names, phones and emails. homefit should drop them or only show office/MLS info.

## 2. Alternatives (solo dev, today)

| Option | Free tier | Key / sign-up | Real listings? | TOS risk | Verdict |
|---|---|---|---|---|---|
| **RentCast** | yes, 50 req/mo | account + Developer plan; card UNVERIFIED | yes, active sale + rental, nationwide | low; licence explicitly allows display, AI use, no attribution | **pick** |
| **Zillow Bridge (MLS Listings)** — https://www.zillowgroup.com/developers/api/mls-broker-data/mls-listings/ | n/a | "The platform is currently invite only"; "All data access is at the discretion of our individual MLS partners"; Bridge docs: each dataset "require[s] approval from the data provider", which may need licence agreements and fees | yes (MLS) | low once approved, but needs an MLS/brokerage relationship | **not reachable** by Fri |
| **ATTOM** — https://api.developer.attomdata.com/docs, /legal | 30-day free trial | sign-up form; Site Terms §3.6: you "may be asked to authorize … ATTOM to charge the applicable fees … upon the expiration of the free trial" | mainly property, tax, AVM and sales records. Active-listing coverage in the trial UNVERIFIED | **high for this use**: §1.2 limits trial use "solely to test and evaluate … internal evaluation only", so not a public demo | no |
| **Estated** — estated.com, ATTOM help center | — | ATTOM "does not currently market this to new customers" | property records, not listings | n/a | no |
| **SimplyRETS demo** — https://docs.simplyrets.com/api/index.html | yes, public `simplyrets`/`simplyrets` creds, no sign-up | none for the demo | **no**: "these test listings are not live RETS listings". Live data needs your own MLS feed | low | no gain over our own demo data, though its schema (photos, remarks, school, association) is a useful model |
| **RapidAPI "Realtor" wrappers** (e.g. rapidapi.com/ntd119/api/realtor-search, realtor16, realtor-intelligence-api) | most have free tiers | RapidAPI account + key | yes, but **scraped** | **HIGH**: self-described "unofficial API realtor com", or they parse realtor.com URLs and return rdcpix photo URLs. That's realtor.com's data without its licence | **flag: scraping. Do not use** |

Direct scraping of Zillow, Redfin or Realtor is out for the same reason (DESIGN.md already rules it out).

## 3. RentCast → homefit `Listing` mapping

Current type: `src/types.ts`, `Listing`. The source interface is `src/data/source.ts`.

### Core fields

| homefit | RentCast | Note |
|---|---|---|
| `id` | `id` | prefix `rc:` to avoid clashing with demo ids |
| `mode` | endpoint used | sale → `buy`, rental/long-term → `rent` |
| `address` | `formattedAddress` | |
| `city`, `state`, `zip` | `city`, `state`, `zipCode` | |
| `neighborhood` | — | **missing**. Use `county`/zip, or our own centroid table per metro |
| `metro` | derived from query | the query is per metro |
| `lat`, `lng` | `latitude`, `longitude` | drop the record if missing |
| `price` | `price` | rent is monthly, sale is list price |
| `beds`, `baths` | `bedrooms`, `bathrooms` | |
| `sqft`, `yearBuilt` | `squareFootage`, `yearBuilt` | optional on both sides already |
| `propertyType` | `propertyType` | Single Family→house, Condo→condo, Townhouse→townhouse, Apartment→apartment. Multi-Family→apartment (judgment call). Drop Manufactured and Land, or widen the enum |
| `hoaMonthly` | `hoa.fee` | |
| `daysOnMarket` | `daysOnMarket` | |
| `lastSeenDate` | `lastSeenDate` | the 14-day freshness rule works as-is |
| `source` | — | `{name:"RentCast", kind:"rentcast", asOf: snapshot date}`. No public listing URL is in the schema, so `url` stays unset |
| `flood` | — | unchanged, still from FEMA or `not_in_listing` |
| photos | — | none. The widget must keep its no-photo layout |

### Receipt tags

| Tag | Listing endpoint | `/properties` `features` (county records, extra call) | Result |
|---|---|---|---|
| `garage` | no | `features.garage` (bool), `garageType` | **supportable** via a features join |
| `pool` | no | `features.pool` (bool), `poolType` | **supportable** via a features join |
| `single_story` | no | `features.floorCount` | **supportable**: floorCount == 1 |
| `no_hoa` (buy) | `hoa.fee` | — | **partly supportable**: fee present and > 0 means HOA. A missing `hoa` means unknown, not "no HOA", so it stays "not stated" |
| `new_roof` | no | `roofType` is material, not age | **not stated** |
| `fenced_yard` | no (only `lotSize`) | no | **not stated**. `lotSize` could be shown as an "approximated" chip, but never as a confirmed yard |
| `in_unit_laundry` | no | no | **not stated** |
| `adu` | no | `features.unitCount` (multi-unit only) | **not stated** |
| `home_office` | no | `roomCount` (not specific) | **not stated** |
| `dog_ok`, `cat_ok` (rent) | no | no | **not stated** |
| parking (not a tag yet) | no | garage only | garage only |

Caveats:
- The features join assumes `/properties` and `/listings` share the same `id` format. The documented examples look the same ("3821-Hargis-St,-Austin,-TX-78723"), but no page states it, so this is UNVERIFIED.
- County records describe the parcel, not the rental unit. For apartments and condos, `pool` or `garage` may mean a shared amenity.
- Tag `source` should read "county records via RentCast", so the receipt stays honest.

Net effect: with real data, the "confirmed only" (`must_have_strict`) chip will exclude almost everything for yard, laundry or pets. The near-miss and "not stated" paths become the normal case, so the honest copy we already have matters even more.

## 4. Adapter plan

1. **`RentCastListingSource implements ListingSource`.** The interface is sync today (`all()`/`byId()` over memory), so keep it sync. Load from a **snapshot** written by `scripts/fetch-rentcast.ts`. The snapshot covers 4 queries (Austin and SF Peninsula × sale and rent, `limit=500`, `status=Active`), costing 4 requests, plus up to 4 `/properties` feature pulls, for **≤ 8 requests per refresh**.
2. **Secret.** Use `RENTCAST_API_KEY`, set only as a Vercel env var (`vercel env add`, Production + Preview) and in a local untracked `.env`. It's read server- or script-side only, and never shipped in the widget bundle, logged or committed. Add a test or grep guard that fails CI if a key-like string or `X-Api-Key` value shows up in `src/widget` or `data/`. Restrict the key's endpoints to listings and properties in the RentCast dashboard. Optionally add an IP restriction, though Vercel egress IPs aren't fixed.
3. **Quota guard in code** (RentCast has no hard cap). Use `RENTCAST_MAX_CALLS_PER_MONTH=40` (under 50) and `RENTCAST_MAX_CALLS_PER_DAY=10`. A small counter file (or Vercel Blob/KV entry) is checked before every call and refuses once the limit is hit. Count only 200s, since that's how RentCast bills.
4. **Cache.** The snapshot is the cache, keyed by `{metro, mode}` with a stored `asOf`. Refresh it manually or on a ≥ 7-day cron. The live tool path never calls RentCast per search, so ChatGPT traffic can't burn quota.
5. **Fallback.** If the key is missing, the quota is reached, or a fetch fails (401/403 `billing/subscription-inactive`/429/5xx), keep serving the last good snapshot. With no snapshot, `defaultSource` stays `DemoListingSource`. `source.kind` and the receipt header always say which one is live.
6. **Privacy.** Strip `listingAgent.email` and `listingAgent.phone` at ingest, and keep only office name and MLS number.
7. **Tests.**
   - Mapper unit tests on recorded RentCast fixture JSON (hand-written from the documented schema, no live calls in CI): propertyType mapping, a missing `hoa` stays unknown, missing lat/lng is dropped, and features map to tags with `source`.
   - Quota-guard tests: refuses at the cap, only 200s count, and falls back to demo when no key is set.
   - Contract test that `searchHomes` and the receipt behave the same over a RentCast-shaped fixture source.
   - The existing flow test runs against both sources.

## What Jordi would need to do

1. Open **https://app.rentcast.io/app/api**, click **Sign In**, and create an account (G).
2. Click **Select Plan** and choose **Developer ($0, 50 requests/mo)** (G). Watch whether it asks for a card: that's the unverified point. If it does, know that anything over 50 requests is billed at $0.20 each with no cap on RentCast's side. Our code cap is the only protection.
3. Click **Create API Key**, restricted to the listings and properties endpoints. Paste it into Vercel as `RENTCAST_API_KEY` himself, or put it in the vault, never in chat or the repo.
