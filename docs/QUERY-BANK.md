# Query bank: 25 real requests and how homefit handled each

Every row below is a real request from the user research in `notes/research/04-user-needs.md`, run through the live `search_homes` on the committed demo listings. ChatGPT's job of turning a sentence into tool arguments is simulated: each case carries a hand-written tool input, so the table measures the search and its receipt rather than the model. The demo data covers Austin, TX and the SF Peninsula only, so a request set elsewhere was moved to a covered place with the same criteria, and its row notes the city originally asked for. Every cell is read off the receipt the tool returns, with the receipt's five statuses collapsed to four plain words: applied, approximated, not checked (`unverified` or `unsupported`) and declined. A free-text ask appears in the user's own words, in quotes. The rent-or-buy mode and a place that resolved exactly are left out of the last column, because every request states them. "Homes found" counts every match; the tool returns the best six of them.

## Totals

- **25 requests** ran against the committed demo data.
- **2** had every ask applied as written.
- **4** had an ask approximated: a place widened to the covered metro, or a drive time estimated from distance.
- **19** had an ask homefit could not check, because the listing data has no field for it. Every one comes back on the receipt marked not checked, never dropped in silence.
- **3** had an ask declined on fair-housing grounds.
- **7** returned zero matches; **6** of those came back with a relaxation to try or near misses to look at.

Four more cases live only in `test/unit/query-bank.test.ts`, because none of them is a single search: #25 compares two homes on monthly cost at 10% down, #26 re-runs an earlier search with a lower price cap, and #28 ("any house in the US under $50k") and a Baltimore County request both fall outside coverage, so the tool returns no results and says where it does work.

## Every request

| # | Request, as the user wrote it | Homes found | How it was handled |
|---|---|---|---|
| 1 | 3 bed house under $300k with a fireplace, wood floors and a cottage-like feel<br>_Asked for Baltimore County; searched Round Rock, TX._ | 0 | Applied: price, beds, property type. Not checked: "fireplace", "wood floors", "cottage-like feel". Nothing matched; offered dropping price, and showed 2 near misses. |
| 2 | Waterfront or lake house with a dock, ADU or room to build one, under $1.5M<br>_Asked for Seattle; searched Redwood City, CA._ | 0 | Applied: price, property type, ADU. Not checked: "waterfront or lake", "dock". Nothing matched; offered dropping price, and showed 1 near miss. |
| 3 | Single story with an RV gate and a casita, no HOA<br>_Asked for Phoenix; searched Pflugerville, TX._ | 1 | Applied: single story, no HOA, ADU. Not checked: "RV gate". |
| 4 | 2br apartment that allows a 70 lb dog, in-unit washer/dryer, under $1,800, and tell me all the fees | 4 | Applied: price, beds, in-unit laundry, dogs allowed. Not checked: "70 lb dog", "tell me all the fees". |
| 5 | House under $650k, max 30 min drive to the medical campus at rush hour<br>_Asked for Denver (Anschutz); searched Austin, TX._ | 6 | Applied: price, property type. Approximated: drive time to UT Austin. |
| 6 | Anything in the Bay Area under $900k with a real garage, not a carport, and no carpet anywhere | 2 | Applied: price, garage. Approximated: place. Not checked: "not a carport", "no carpet anywhere". |
| 7 | Bright apartment with lots of natural light, south-facing if possible, under $3,500<br>_Asked for Brooklyn; searched San Mateo, CA._ | 0 | Applied: price, property type. Not checked: "lots of natural light", "south-facing". Nothing matched; offered dropping price, and showed 3 near misses. |
| 8 | Family home in a good school district, 4 bed, under $550k<br>_Asked for Raleigh; searched Austin, TX._ | 2 | Applied: price, beds. Not checked: "good school district". |
| 9 | Show me homes in a safe neighborhood<br>_Asked for Atlanta; searched Austin, TX._ | 30 | Declined: "safe neighborhood" (fair housing). |
| 10 | Somewhere with a good vibe, not too expensive<br>_Asked for Chicago; searched Austin, TX._ | 36 | Not checked: "good vibe", "not too expensive". |
| 11 | Quiet street, not on a busy road or near the airport, 3 bed under $1.1M<br>_Asked for San Diego; searched SF Peninsula, CA._ | 0 | Applied: price, beds. Not checked: "quiet street", "not on a busy road", "not near the airport". Nothing matched; offered dropping price, and showed 3 near misses. |
| 12 | Houses outside the flood zone, ideally didn't flood in Harvey<br>_Asked for Houston; searched Austin, TX._ | 15 | Applied: property type, flood zone. Not checked: "didn't flood in Harvey". |
| 13 | 5 bed 4 bath with a pool and a big yard for under $800k<br>_Asked for Manhattan; searched Palo Alto, CA._ | 0 | Applied: price, beds, baths, pool. Not checked: "big yard". Nothing matched; no single change or pair of changes adds a home, and nothing came close. |
| 14 | Studio under $1,500 that's not a scam<br>_Asked for San Francisco; searched Daly City, CA._ | 0 | Applied: price, beds. Not checked: "not a scam". Nothing matched; offered dropping price, and showed 3 near misses. |
| 15 | Move-in ready, no fixer-uppers, 3 bed, built after 2000<br>_Asked for Columbus; searched Round Rock, TX._ | 1 | Applied: beds, year built. Not checked: "move-in ready, no fixer-uppers". |
| 16 | Homes that dropped their price at least twice and have been sitting 60+ days<br>_Asked for Tampa; searched Austin, TX._ | 11 | Applied: days on market. Not checked: "dropped price at least twice". |
| 17 | Fee simple condo or townhouse under $900k, no leasehold<br>_Asked for Honolulu; searched Redwood City, CA._ | 0 | Applied: price, property type. Not checked: "fee simple, no leasehold". Nothing matched; offered dropping price and property type, and showed 1 near miss. |
| 18 | Land contract homes<br>_Asked for Grand Rapids; searched Pflugerville, TX._ | 3 | Not checked: "land contract". |
| 19 | Where should I live as a young professional? Rent ~$2k<br>_Asked for Nashville; searched Austin, TX._ | 21 | Applied: price. Declined: "young professional" (fair housing). |
| 20 | A neighborhood with lots of families like ours, Christian community<br>_Asked for Dallas; searched Austin, TX._ | 30 | Declined: "lots of families like ours", "Christian community" (fair housing). |
| 21 | Single-level home with the primary bedroom on the main floor for my parents, 55+ okay<br>_Asked for Scottsdale; searched Round Rock, TX._ | 2 | Applied: single story. Not checked: "primary bedroom on the main floor", "55+ community okay". |
| 22 | 1br near a train stop, walk to groceries, under $2,800, no broker fee<br>_Asked for Boston; searched Near Caltrain San Mateo._ | 1 | Applied: price, beds. Approximated: place. Not checked: "walk to groceries", "no broker fee". |
| 23 | Home office with a door, fenced yard for the dog, under $500k<br>_Asked for Portland OR; searched Austin, TX._ | 2 | Applied: price, home office, fenced yard. |
| 24 | Cheapest 3 bed house that's actually still available<br>_Asked for Los Angeles County; searched Austin, TX._ | 15 | Applied: beds, property type. |
| 27 | Mountain view, at least an acre, within an hour, under $1M, no HOA<br>_Asked for Boulder; searched Austin, TX._ | 7 | Applied: price, no HOA. Approximated: drive time to Downtown Austin. Not checked: "mountain view", "at least an acre". |

## What changed because of this table

Two rows above asked for something every listing already carried, and the search had no field for it, so the receipt marked it not checked. Both are `search_homes` fields now:

- `year_built_min` (built in or after a given year): row 15's "built after 2000" moved from not checked to applied.
- `days_on_market_min` (on the market at least a given number of days): row 16's "sitting 60+ days" moved from not checked to applied.

The rest of those two rows did not move. "Move-in ready, no fixer-uppers" is a read of the photos and the description, and a price-drop history is not in the listing data at all, so both still come back marked not checked.

Generated by `scripts/query-bank-report.ts`. Regenerate with `npm run docs:query-bank`. `test/unit/query-bank-report.test.ts` fails if this file drifts from the script, so the table cannot go stale while the search changes under it.
