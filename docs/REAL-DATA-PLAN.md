# Real data at scale: owning the listing pipeline

homefit runs on labeled demo listings today, and a one-time RentCast snapshot is the short-term bridge. Neither is the product. RentCast doesn't say where its listings come from, only that they come "from various public sources" and "not directly from the MLS" (research 06). A home search built on that inherits its gaps and its staleness, and has nothing to say when a renter asks "is this real, and is it still available?"

The product is the HiringCafe idea applied to homes: go to the source of each listing, keep only what the source still publishes, and say where every fact came from. This document is the plan for doing that end to end. Facts marked *to check* are not confirmed yet. "Research 0N" means the notes in `docs/handoff/research/` (PR #19).

## What "the source" is

| | Jobs (HiringCafe) | Rentals | Homes for sale |
|---|---|---|---|
| Who publishes the listing | The employer | The landlord or property manager | The listing broker |
| The system it lives in | An applicant-tracking system (Greenhouse, Lever, Workday) | Property-management software (Buildium, AppFolio, Yardi, Entrata, RealPage, Rent Manager) | The local MLS |
| How it gets out today | Public job-board pages and feeds | Syndication feeds (MITS XML) to Zillow, Apartments.com, Zumper and others | IDX and VOW feeds to licensed brokers and their sites |
| Open to us | Yes, by design | Partly: Buildium publishes a documented public feed; the rest need a partner agreement | Only through a brokerage |

Rentals can be done first-party. For-sale listings can't be done without a broker license, so the plan treats them separately.

## Rentals, step by step

### 1. Know every rental before it's listed

Start from land, not listings. County appraisal rolls list every parcel with its owner. Travis Central Appraisal District publishes appraisal roll and improvement exports for download (fields *to check*); San Mateo County's assessor roll is the equivalent (access terms *to check*).

A parcel is a likely rental when the owner's mailing address differs from the property, it has no homestead exemption (Texas), or it is multifamily. That gives a per-ZIP count of rental units, which is the denominator for coverage: listings found divided by expected vacancies (rental units times the Census ACS vacancy rate for the area).

### 2. Map owners to managers, and managers to their software

Most rentals are owned by an LLC and run by a management company. Join owner names to state business filings, then to the manager's website. The website shows which platform it runs on from its listing links: `*.managebuilding.com` is Buildium, `*.appfolio.com/listings` is AppFolio, RentCafe is Yardi, ProspectPortal is Entrata.

The output is a coverage map per metro: what share of likely rental units sit with managers on each platform. That map decides which partnerships matter first. It is built from public records and each manager's own homepage, not by crawling listing pages.

### 3. Ingest from the source, with permission

- **Buildium:** its help center documents a public MITS 3.0 XML feed per manager and suggests reading it once a day. It carries pets, amenities such as "Fenced yard", deposit, description and photos (research 05). Read it daily for every Buildium manager on the map.
- **AppFolio, Yardi, Entrata, RealPage:** their listing pages forbid robots in their terms, so no crawling. Apply as a listing partner. There is precedent for a free newcomer: Dwellsy, which charges landlords nothing, gets listings through partnerships with AppFolio, Entrata and Yardi (its 2020 press release), and sits on AppFolio's basic syndication list next to Zillow and Apartments.com (research 06). Buildium's partner route is reportedly a revenue-share agreement and about three months.
- **Managers directly:** a manager can add homefit as a syndication destination or give us a feed URL. Listing on homefit is free for them; it's distribution, the same deal they get from every other listing site.
- **Small landlords with no software:** a listing form that checks the lister against the county owner of record before the listing goes live.

### 4. Keep only what's true now

- **One home, one record.** Normalize every address and unit, then join it to the county parcel ID. Duplicates across feeds collapse to one listing, and the source closest to the landlord wins each field.
- **Gone means gone.** A listing is live only while its source feed still carries it. When it drops out, it leaves search the same day. This is HiringCafe's answer to ghost jobs.
- **Scam check.** Compare the lister with the parcel's owner and manager, and flag rents far below what the same building or nearby comparable units ask.
- **Every field keeps its source and date.** The receipt already shows each criterion as applied, approximated or not stated. With first-party data it can say "dogs allowed, from the manager's feed, Dec 9".

## Homes for sale

There is no first-party source for resale homes except the MLS, and MLS data goes only to licensed brokers. The route:

1. Get a broker license or partner with a brokerage, and join each metro's MLS: Unlock MLS in Austin, MLSListings for San Mateo and Santa Clara counties.
2. Take the IDX or VOW feed over the RESO Web API. This can start now: RESO runs a developer reference server with the previous year of Unlock MLS listings, so the RESO adapter can be built and tested before any license (test use only).
3. Builders and for-sale-by-owner sellers list directly, with ownership checked against the county deed. Builders' own sites forbid reuse of their inventory (research 05), so this only works by agreement.
4. Fill gaps from public records: beds, baths, size, taxes and sale history. California's recorded transfer tax reveals sale prices; Texas doesn't disclose them, so in Austin, sold prices come only from the MLS.

## Owning the rest of the answer

The same rule applies to everything a listing card shows:

- **Commute:** today an estimate from straight-line distance. Next, routing on OpenStreetMap data with a self-hosted router, so drive times come from roads.
- **Flood risk:** FEMA's flood hazard maps instead of demo zones.
- **Schools:** attendance boundaries from each district's published maps.
- **Rent context:** HUD Fair Market Rents and the parcel's own rent history.

## Order of work

| Phase | What ships | What it proves |
|---|---|---|
| 0, now | RentCast snapshot behind the `ListingSource` interface, demo data as fallback | The app works on real listings |
| 1, weeks | Austin: parcel roll, likely-rental map, manager-to-platform map, daily Buildium ingest, parcel-ID dedupe, same-day removal | First-party rentals work end to end for one metro, with a coverage number |
| 2, months | Partner applications to AppFolio, Yardi, Entrata and Buildium; manager opt-in; landlord form with owner check | Coverage beyond Buildium |
| 3 | Brokerage and MLS feeds for sale listings, using the RESO adapter built in phase 1 | For-sale homes on the same footing |

RentCast drops out of each area as first-party coverage replaces it.

## How we'd know it's working

- **Coverage:** listings found divided by expected vacant rentals, per ZIP.
- **Freshness:** time from a change at the source to the change in search.
- **Ghost rate:** share of listings a renter contacts that turn out to be gone.
- **Duplicates:** share of homes that appear more than once.
- **Stated fields:** share of criteria the receipt can answer from the source instead of "not stated".

## What stays off the table

No scraping of sites whose terms forbid it (Zillow, Redfin, Realtor.com, Apartments.com, Craigslist, AppFolio listing pages, builders). No copying photos. No claim of MLS licensing until there is one.
