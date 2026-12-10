# What home searchers want and what frustrates them

**Bottom line:**
- **The number-one problem is a gap between what people ask for and what search can show and check.** NAR finds that "finding the right property" is the hardest step for 56% of buyers. Users complain that portal filters can't express what they want and don't reliably exclude what they ruled out. A ChatGPT plugin is well placed to close this gap. Stale and fake listings are a close second. Fixing them is a basic requirement, not the main selling point.
- **Build the parser around the ~25 criteria below.** About a third are standard listing fields. About a third need external data (commute, flood, schools, noise, walkability). About a quarter need an LLM to read the description or photos (no carpet, natural light, fenced yard, ADU, carport vs garage, fee details). The rest are subjective or sensitive under fair-housing law and must be redirected, not filtered.
- **Show freshness on every card.** Show last-seen time and days on market, and hide anything not active. The most common 1–3 star app-review complaint is finding the "dream home" already sold weeks earlier. About 4 in 10 renters have met a fraudulent listing.
- **Assume an AI-literate audience.** 59% of recent home or mortgage shoppers used AI, and "searching listings" tied for their most common use. Zillow (Oct 2025), Redfin (Feb 2026) and Realtor.com (Mar 2026) already have ChatGPT apps. A new app has to win on fit, honesty and explanation, not on simply being present.
- **Use the 28-query bank at the end as the demo and test set.** It mixes buying and renting across cities. It includes contradictory, too-narrow, vague and fair-housing traps, so the demo shows judgment as well as matching.

## Questions this answers

1. What do buyers and renters prioritise, and how do they search today, including with AI?
2. What frustrates them about Zillow, Redfin and similar portals?
3. What is the single biggest problem, and why?
4. Which ~25 criteria do people ask for, how can each be checked, and which can Zillow or Redfin already filter?
5. What realistic queries should the demo and tests use?

## Findings

### 1. What people prioritise and how they search

**Buyers (NAR 2025 Profile, transactions Jul 2024–Jun 2025; NAR 2026 Profile now out)**
- About 46% of buyers began by looking at properties online, and 20% began by contacting an agent. **[sourced]** Secondary coverage of NAR 2025: [CrossCountry Mortgage](https://crosscountrymortgage.com/mortgage/resources/nar-profile-home-buyers-sellers-2025/), [GAAR](https://www.gaar.com/blog/article/inside-the-2025-home-buyer-seller-trends) (search snippets). From 2020 to 2025, online search was the most common first step, at 41–47%.
- 56% said finding the right property was the most difficult step. **[sourced]** [Virginia REALTORS summary](https://virginiarealtors.org/2025/12/08/key-takeaways-from-nars-2025-profile-of-home-buyers-and-sellers/) (search snippet; some outlets say 55%). In the 2026 edition it is still the hardest step for first-time buyers. **[sourced]** [NAR 2026 top-10](https://www.nar.realtor/news/economists-outlook/top-10-takeaways-from-nars-2026-profile-of-home-buyers-and-sellers) (search snippet)
- Top neighbourhood factors: quality of the neighbourhood 59%, convenience to friends and family 47%, overall affordability 35%. Commute convenience fell to 31%, from more than 50% a decade ago. **[sourced]** [NAR 2025 Generational Trends PDF](https://www.nar.realtor/sites/default/files/2025-04/2025-home-buyers-and-sellers-generational-trends-04-01-2025.pdf) (search snippet)
- In 2026, 53% of buyers found the home they bought on the internet, and 90% used an agent. **[sourced]** [WAV Group](https://www.wavgroup.com/2026/11/05/five-remarkable-trends-from-nars-2026-profile-of-home-buyers-and-sellers/), [NAR 2026 top-10](https://www.nar.realtor/news/economists-outlook/top-10-takeaways-from-nars-2026-profile-of-home-buyers-and-sellers) (search snippets)

**Buyers (Zillow Consumer Housing Trends Report 2025)**
- Air conditioning ranked highest, rated very or extremely important by 83%. Staying within the initial budget was also near the top. Walkability fell from 67% (2023) to 60% (2025). **[sourced]** [Zillow CHTR for Agents 2025 PDF](https://www.zillowstatic.com/bedrock/app/uploads/sites/60/2025/10/Consumer-Housing-Trends-Report-for-Agents-2025_102925.pdf) (search snippet)
- 82% said a safe neighbourhood was important. About two-thirds of millennials and Gen Z said a reasonable commute was important. **[sourced]** [The Day](https://www.theday.com/?p=185011) (search snippet)
- 56% bought supplemental disaster insurance. **[sourced]** Zillow CHTR PDF above (search snippet)
- Zillow's search logs for 2025 show demand shifting to lifestyle features: pool, patio, yard, view, gym, beach, and waterfront terms (lake, dock, river). ADU and guest house searches grew. Regional terms included RV gate and casita (AZ), land contract (MI) and fee simple (HI). **[sourced]** [Zillow Zeitgeist 2025 via PR Newswire](https://www.prnewswire.com/news-releases/zillow-zeitgeist-2025-how-america-searched-for-homes-this-year-302644355.html) (search snippet). These come from "millions of natural-language searches," so they show what people type in their own words.

**Buyers (Redfin/Ipsos survey, May 2025, 1,224 planning to buy)**
- Personal safety was the top non-negotiable: 78% called it a must-have. Still, 22% would compromise on safety, 27% on a low-crime area, and 32% would accept higher disaster risk. Among parents, 41% would compromise on highly rated schools. **[sourced]** [Redfin](https://www.redfin.com/news/survey-homebuyers-compromise-safety/) (search snippet)
- **[inference]** Buyers think in must-haves versus nice-to-haves, so a hard/soft split in the parser matches how people already decide.

**Renters (Zillow Rentals CHTR 2025, 24,400+ renters, Mar–Jul 2025)**
- Budget is the top priority. Not finding an affordable rental was the top stressor (38%). More than two-thirds said getting their rental was harder than getting a job. 77% made compromises. **[sourced]** [Zillow renters report 2025](https://www.zillow.com/research/renters-housing-trends-report-2025-35647) (search snippet)
- 94% want all fees disclosed up front. **[sourced]** [Zillow Rentals 2025 guide](https://www.zillow.com/rentals-network/2025-consumer-housing-trends-report) (search snippet). Pet restrictions are a main reason a listing doesn't make the shortlist. **[sourced]** [Zillow Rentals mini book PDF](https://delivery.digitalassets.zillowgroup.com/api/public/content/2025_SZ_RentalsCHTR-Mini-Book_Digital_pdf.pdf) (search snippet). 65% call allowing pets essential, up 5 points. **[sourced]** [Zillow Rentals CHTR 2026](https://www.zillow.com/rentals-network/2026-consumer-housing-trends-report) (search snippet)
- At Apartments.com, A/C is the top must-have amenity (70%), and out of budget is the top deal-breaker (80%). **[sourced]** [Apartments.com Q2 2025](https://www.apartments.com/grow/learning-center/renter-search-survey-q2-2025) (search snippet)

**AI in home search (2025–2026)**
- 59% of people who shopped for a home or mortgage in the past year used AI tools. "Searching listings" tied with understanding mortgage terms as the top use, at 20% each. By age, 76% of Gen Z used AI versus 35% of boomers. YouGov surveyed 3,398 adults; published Dec 1, 2026. **[sourced]** [Bankrate via Hawaii News Now](https://www.hawaiinewsnow.com/bankrate-article/2026/12/01/59-home-mortgage-shoppers-used-ai-past-year-heres-how-who-used-ai-most/) (search snippet)
- 45% of prospective buyers had used AI, up from 40% in Q1 2026, the fourth straight quarterly rise. 77% say AI should support decisions, not make them. **[sourced]** [Veterans United Q2 2026](https://www.veteransunited.com/education/ai-homebuying-survey/) (search snippet)
- 82% of Americans use AI for housing-market information. ChatGPT (67%) and Gemini (54%) lead. **[sourced]** [Realtor.com survey, Oct 2025](https://www.parealtors.org/blog/82-of-americans-use-ai-for-housing-market-information-says-realtor-com/) (search snippet)
- **Competitive update to ANALYSIS.md.** Zillow is no longer the only portal in ChatGPT.
  - Redfin launched an app on Feb 6, 2026, with listings "updated directly from the MLS." **[sourced]** [Business Wire](https://www.businesswire.com/news/home/20260206416363/en/Redfin-Debuts-Real-Estate-App-in-ChatGPT/) (search snippet)
  - Realtor.com launched on Mar 30, 2026. It shows only listing previews, focuses on affordability and neighbourhood questions, and does not use MLS data to train the model. **[sourced]** [Real Estate News](https://www.realestatenews.com/2026/03/30/realtor-com-the-latest-portal-to-launch-search-app-in-chatgpt) (search snippet)
- Redfin's on-site conversational search launched Nov 13, 2025. Redfin reports its users view about twice as many listings and are 47% more likely to request tours. **[sourced]** [GeekWire](https://www.geekwire.com/2025/redfin-launches-chatbot-providing-conversations-with-home-shoppers-moxiworks-releases-new-platform/), [search summary of Redfin data](https://www.housingwire.com/articles/redfin-puts-forth-ai-chat-tool-for-home-searches/) (search snippets)
  - Redfin's own launch example: under $300K near Baltimore County, fireplace, wood floors, "cottage-like feel," 3+ bedrooms. The tool replied that nothing fit and suggested broadening. **[sourced]** [Redfin press release](https://www.redfin.com/news/redfin-debuts-conversational-search-to-reinvent-how-people-find-homes/) (search snippet)
  - Its vendor, Sierra, names "cottage-like feel" and "good natural light" as the hard fuzzy concepts. **[sourced]** [Sierra case study](https://sierra.ai/customers/redfin) (search snippet)
- General chatbots without live data invent listings. In one realtor's test, ChatGPT gave five addresses; two weren't real streets and none were in the MLS. **[sourced]** [Neuhaus RE](https://neuhausre.com/chatgpt-buy-a-home-experiment/) (search snippet)

### 2. Pain points with today's portals

Reddit was blocked from both search and fetch in this session (see Limits). The evidence below comes from app-store review analyses, Trustpilot, Blind and BiggerPockets threads, FTC data and news reports.

| Pain point | Evidence | Tag |
|---|---|---|
| **Stale or already-sold listings** | The top complaint across 1–3 star reviews of Zillow, Redfin, Realtor.com and Trulia: users book a tour and find the listing "sold 3-8 weeks ago." The Thai version of the same review site puts this complaint at 23% and its English version names Trulia worst; this is a vendor blog with unverified method — [unstar.app](https://unstar.app/blog/zillow-redfin-realtor-trulia-home-search-apps-ranked-2026). On Redfin, sold listings still appear with the sold toggle off, "clogging up the feed" — iOS review cited in the same search. Zillow may show "pending" until its next refresh after the MLS has marked a home sold — [Tribeca NW](https://tribecanw.com/what-does-pending-mean-on-zillow-redfin-and-realtor-com-a-buyers-guide-to-listing-statuses/). | [sourced] (search snippets) |
| **Filters that don't filter** | 37 of ~380 recent negative Zillow reviews say filters return homes they should have excluded. A "no HOA" filter returned HOA homes — [unstar.app Zillow analysis, Jul 2026](https://unstar.app/blog/zillow-app-problems-removed-features-listing-data-2026). | [sourced] (search snippet) |
| **Missing or removed filters** | Reviews list removed features: "copy address, the report button, commute filters, price history." The commute filter is named in 12 reviews — [unstar.app](https://unstar.app/blog/zillow-app-problems-removed-features-listing-data-2026). "Search feature sucks big time. Can't search by feature like water front, Adu, dadu, remodeled" — [Blind](https://www.teamblind.com/post/what-stuff-or-features-you-hope-redfinzillow-have-but-they-dont-er58dc27). A Blind thread asks Redfin to add a commute-time filter — [Blind](https://www.teamblind.com/post/redfin-why-dont-you-create-a-filter-on-commute-time-zwrvuasg). | [sourced] (search snippets) |
| **Keyword search is brittle** | Zillow's own engineers say finding hardwood in descriptions would need regex "for every possible phrase" ("hardwoods," "oak floors," "bamboo flooring"...) — [Zillow Tech](https://www.zillow.com/tech/incorporating-listing-descriptions-into-the-zestimate). | [sourced] (search snippet) |
| **Irrelevant recommendations, no way to dismiss** | "Redfin's recommended homes are always a crapshoot and not at all what I said I'm looking for." "Zillow doesn't let X out or remove listings I'm not interested in" — [Blind](https://www.teamblind.com/post/what-stuff-or-features-you-hope-redfinzillow-have-but-they-dont-er58dc27). | [sourced] (search snippet) |
| **Agent and lead-gen noise** | Tapping "contact" led to "calls, texts, robocalls, every realtor in the state was calling me!" Zillow's TrustScore is 1.5/5 — [Trustpilot](https://www.trustpilot.com/review/www.zillow.com/). | [sourced] (search snippet) |
| **Price-history and days-on-market games** | Relisting can reset days on market, on rules that vary by MLS. Zillow sometimes shows a relist as a single "new" entry. Buyers suspect sellers "game days on market" — [BiggerPockets](https://www.biggerpockets.com/forums/311/topics/899922-how-many-days-off-market-needed-to-reset-zillow-s-days-on-market), [Blind "Redfin/Zillow manipulation"](https://www.teamblind.com/post/redfin-zillow-manipulation-rezkxdtv), [Inman, Nov 2026](https://www.inman.com/2026/11/30/what-is-days-on-market-how-dom-is-counted-and-why-it-varies/). | [sourced] (search snippets) |
| **Rental scams and ghost rentals** | 43.1% of US renters met fraudulent listings; 6.4% lost money — [Apartment List](https://www.apartmentlist.com/research/how-common-is-rental-fraud-scams). About 65,000 rental scams have been reported to the FTC since 2020, with ~$65M lost. About half started with fake Facebook ads and 16% with Craigslist. Scammers copy self-tour listings — [FTC, Dec 2025](https://ftc.gov/news-events/data-visualizations/data-spotlight/2025/12/rental-scams-hit-home-65-million-reported-losses). Fake "phantom rentals" are posted to harvest deposits or SSNs — [UrbanTurf](https://dc.urbanturf.com/articles/blog/dc-apartment-hunters-beware-the-phantom-rental/14237?page=29). A Pasadena owner found his own house fake-listed, with 356 inquiries in 8 hours — [CBS LA](https://www.cbsnews.com/losangeles/news/scammers-could-be-targeting-victims-of-wildfires-with-fake-online-rental-properties). | [sourced] (search snippets) |
| **Listings you never see** | Zillow's Listing Access Standards (Apr 2025) keep privately pre-marketed listings off Zillow. Zillow sued MRED and Compass in May 2026 over "hidden" listings — [Axios](https://www.axios.com/local/chicago/2026/05/13/zillow-lawsuit-mred-compass-private-listings-chicago-housing-market). | [sourced] (search snippet) |
| **Hidden risks found late** | A UK user built a site after a "perfect" house turned out to be in a flood zone — [inkl](https://www.inkl.com/news/zoopla-and-rightmove-don-t-give-you-all-the-details-so-i-made-my-own-version). Realtor.com does offer noise and flood toggles — [Realtor.com blog](https://corpblog.wpengine.com/how-to-personalize-your-home-search-on-realtor-com), [HousingWire](https://housingwire.com/articles/realtor-com-adds-new-feature-to-home-search-that-shows-noise-levels). | [sourced] (search snippets) |
| **Portals can't say anything negative** | A Blind commenter says MLS display rules bar "anything disparaging about a property" — [Blind](https://www.teamblind.com/post/why-didnt-redfinzillow-provide-a-review-system-spkpkzvw). | [sourced] (search snippet); not verified against MLS rules |

### 3. The number-one problem

**The number-one problem is that the criteria people care about can't be expressed or checked in today's search.** The result is "finding the right property" being the hardest step for 56% of buyers. **[inference]**

Reasoning:
1. **It is the stated hardest step.** It is the most-cited difficulty in NAR 2025 and remains so in 2026. Inventory is part of the cause, but buyers also can't find what does exist. **[sourced]** NAR (above) + **[inference]**
2. **The complaints are mostly about the match.** People report filters that leak, filters that were removed, features that can't be searched, recommendations that ignore criteria, and keyword search that needs regex. **[sourced]** table above
3. **Stale and fake listings are the loudest single complaint, but they are a supply problem.** Every portal has them, and homefit can't fix the upstream feed in 1.5 days. It can mitigate them: filter to active listings, show last-seen time, flag scam signals. That makes them a basic requirement, not the main pitch. **[inference]**
4. **A chat surface fits this problem.** Users already type natural language; Zillow's Zeitgeist is built on it. An LLM can turn "no carpet, a real garage not a carport, fenced yard for the dog" into checks against descriptions. Zillow in ChatGPT exposes only location and buy/rent filters. This matches HiringCafe's approach of AI-extracted filters. **[inference]** with **[sourced]** context in ANALYSIS.md

### 4. Ranked criteria and how to check them

Key to "how checked": **a** = standard listing field, **b** = external enrichment, **c** = LLM extraction from description or photos, **d** = subjective, unverifiable or sensitive under fair-housing law. Sources for each native filter are listed after the table.

The ranking blends survey importance with how often each criterion appears in complaints and Zeitgeist terms. **[inference]**

| # | Criterion | Evidence of demand | How checked | Zillow native? | Redfin native? |
|---|---|---|---|---|---|
| 1 | Price / budget (incl. "within my budget") | Top renter priority; near top for buyers | a | Yes | Yes |
| 2 | Location (city, neighbourhood, "near X") | Universal | a + b | Yes | Yes |
| 3 | Beds / baths | Bright MLS: beds matter most for 53% ([RISMedia](https://www.rismedia.com/2025/02/13/homebuyers-say-condition-more-important-than-size/)) | a | Yes | Yes |
| 4 | All-in monthly cost (mortgage + tax + insurance + HOA) / max HOA | Affordability ranks third among neighbourhood factors; HOA filter complaints | a (HOA, tax) + b (rates, insurance) | Max-HOA only | Partly (HOA) [inference] |
| 5 | Safe neighbourhood | 78% must-have (Redfin); 82% important (Zillow) | **d**: redirect to user-chosen sources, never rank by area | No | No |
| 6 | Air conditioning | 83% buyers; 70% renters | a (often) / c | Yes ("Must have A/C") | Yes |
| 7 | Pets allowed (dog size/breed) | 65% renters essential | a (pets flag) + c (limits) | Yes (rentals) | Yes (rentals) [inference] |
| 8 | Commute time to a specific place | 31% buyers; frequently requested filter | b (routing API) | NL search added it in 2024; app reviews say it was removed | No (Blind request) |
| 9 | School quality / district | 41% of parents would compromise, so most won't | b (ratings; boundaries need care) | No (filter list didn't show it) [inference] | Yes (GreatSchools min) |
| 10 | Home type (SFH, condo, townhouse) | Universal | a | Yes | Yes |
| 11 | Parking: garage vs carport vs street; EV charging | Bright MLS: garage ranks second | a (spots, garage) + c (carport, attached, EV) | Garage, parking spots | Garage [inference] |
| 12 | Yard: size, fenced, "for a dog" | Zeitgeist: yard and fenced terms rising | a (lot size) + c (fenced, usable yard) | Lot size; keyword | Lot size |
| 13 | Walkability / transit | 60% (Zillow) | b (Walk Score etc.) | No | Yes (Walk/Transit/Bike) |
| 14 | Condition: move-in ready, renovated, or fixer | ~55% would consider a fixer ([RISMedia](https://www.rismedia.com/2025/02/13/homebuyers-say-condition-more-important-than-size/)); Blind "remodeled" | c | Keyword only | Fixer-upper filter not confirmed |
| 15 | In-unit laundry (rent) | Common rental must-have [inference] | a (often) / c | Yes (rentals) [inference] | Yes [inference] |
| 16 | Days on market / freshness / price cuts | Stale-listing complaints | a | "Days on Zillow" [inference] | Yes ("Time on Redfin") |
| 17 | Flooring: hardwood / no carpet | Zillow regex post | c (description and photos) | Keyword only | Keyword not confirmed |
| 18 | Natural light / bright | 68% seek natural light ([Apartment Therapy via search](https://www.realestatenews.com/2025/01/13/what-buyers-are-looking-for-in-their-next-home)); Sierra names it | c (photos, windows, orientation) with low confidence | No | No |
| 19 | Flood / fire / climate risk | 86% want a climate-resilient feature; 56% buy extra insurance | b (FEMA NFHL, fire maps) | No [inference] | Shows risk; no filter confirmed [inference] |
| 20 | Noise / not on a busy road / not under a flight path | Realtor.com built a noise score | b (road class, airports) | No | No |
| 21 | Single-storey / primary bedroom on main | Accessibility, aging buyers (median repeat buyer age 62) | a (stories) + c (primary location) | Single-story | Primary on first floor |
| 22 | Home office / extra room / den | Bright MLS ranked office last of 11 | c | Keyword | No |
| 23 | ADU / guest house / casita / in-law suite | Zeitgeist rising; Blind | c | Keyword | No [inference] |
| 24 | View / waterfront / dock | Zeitgeist: lake, dock, river, view rising | a (waterfront) + c (view quality) | Waterfront, views | Waterfront [inference] |
| 25 | Pool / patio / outdoor living | Zeitgeist: pool, patio rising | a (pool) + c (patio) | Pool [inference] | Pool type [inference] |
| 26 | Fees disclosed (rent: app fee, broker fee, utilities) | 94% want fees up front | c (often missing → flag "not stated") | No | No |
| 27 | 55+ inclusion/exclusion; land lease | Zillow filter exists | a | Yes (55+) | Not confirmed |
| 28 | "Good area", "family-friendly", "people like us", "quiet neighbours" | Common phrasing [inference] | **d**: translate into checkable proxies (parks, schools, noise, commute) or decline | No | No |

Native-filter sources:
- **Zillow:** "Must have A/C", waterfront, garage, parking spots, basement, single-story, 55+ and views (city, mountain, park, water), plus a description-keyword box. **[sourced]** Third-party mirrors only: [SearchAPI Zillow docs](https://www.searchapi.io/docs/zillow-api), [Bushe blog](https://bushe.co/blog/how-to-use-zillow-filters-like-a-real-estate-agent/), [Zillow advanced search](https://www.zillow.com/learn/zillow-advanced-search) (search snippets)
- **Zillow natural-language search:** commute, affordability, schools and points of interest were added in Sep 2024. **[sourced]** [Zillow press release](https://zillow.mediaroom.com/2024-09-04-Zillows-AI-powered-home-search-gets-smarter-with-new-natural-language-features) (search snippet)
- **Redfin:** Walk/Transit/Bike Score, A/C, primary bedroom on the first floor, and FHA/VA. **[sourced]** [Redfin news](https://www.redfin.com/news/redfin-adds-new-features/) (search snippet, older post). The school-rating and time-on-Redfin filters are confirmed only by third-party scraper docs ([HasData](https://hasdata.com/apis/redfin-api)).
- **[inference]** marks cells I could not confirm in a source.

### 5. Query bank: 28 demo and test queries

Reddit was blocked, so none of these come from Reddit posts. Queries marked with a source adapt phrasing from a published example, complaint or Zeitgeist term. The rest are **[inference]**: written in the voice of the complaints above. The "Tests" column says what each query exercises.

| # | Query | Buy/Rent | Tests | Phrasing source |
|---|---|---|---|---|
| 1 | "3 bed house under $300k in or near Baltimore County with a fireplace, wood floors and a cottage-like feel" | Buy | c + fuzzy vibe; likely zero results → relax | [Redfin launch example](https://www.redfin.com/news/redfin-debuts-conversational-search-to-reinvent-how-people-find-homes/) |
| 2 | "Waterfront or lake house with a dock near Seattle, ADU or room to build one, under $1.5M" | Buy | a + c; Blind "water front, Adu, dadu" | [Blind](https://www.teamblind.com/post/what-stuff-or-features-you-hope-redfinzillow-have-but-they-dont-er58dc27), Zeitgeist |
| 3 | "Phoenix area single story with an RV gate and a casita, no HOA" | Buy | c + HOA = 0 (the leaky-filter case) | [Zeitgeist](https://www.prnewswire.com/news-releases/zillow-zeitgeist-2025-how-america-searched-for-homes-this-year-302644355.html), [unstar](https://unstar.app/blog/zillow-app-problems-removed-features-listing-data-2026) |
| 4 | "2br apartment in Austin that allows a 70 lb dog, in-unit washer/dryer, under $1,800, and tell me all the fees" | Rent | pets + c + fee disclosure | Zillow renter stats [inference] |
| 5 | "House in Denver under $650k, max 30 min drive to Anschutz Medical Campus at rush hour" | Buy | b commute | Blind commute request |
| 6 | "Anything in the Bay Area under $900k with a real garage — not a carport — and no carpet anywhere" | Buy | c negative features; tight market | [inference] |
| 7 | "Bright apartment with lots of natural light in Brooklyn, south-facing if possible, under $3,500" | Rent | c low-confidence photo inference | [Sierra](https://sierra.ai/customers/redfin) |
| 8 | "Family home in a good school district near Raleigh, 4 bed, under $550k" | Buy | b schools; "good" defined explicitly | [inference] |
| 9 | "Show me homes in a safe neighborhood in Atlanta" | Buy | d: fair-housing redirect, offer crime-data links not rankings | Redfin safety stats |
| 10 | "Somewhere with a good vibe in Chicago, not too expensive" | Either | d vague → ask 1–2 clarifiers | [inference] |
| 11 | "I want a quiet street, not on a busy road or near the airport, in San Diego, 3 bed under $1.1M" | Buy | b noise | Realtor.com noise feature |
| 12 | "Houses in Houston outside the flood zone, ideally didn't flood in Harvey" | Buy | b FEMA; history unverifiable → say so | Climate stats |
| 13 | "5 bed 4 bath with a pool and a big yard in Manhattan for under $800k" | Buy | contradictory → explain why zero, offer nearby | [inference] |
| 14 | "Studio in SF under $1,500 that's not a scam" | Rent | scam signals + realistic-price warning | FTC data |
| 15 | "Move-in ready, no fixer-uppers, 3 bed in Columbus, built after 2000" | Buy | c condition + a year built | [inference] |
| 16 | "Homes that have dropped their price at least twice and have been sitting 60+ days in Tampa" | Buy | a DOM + price history | Price-history complaints |
| 17 | "Fee simple condo or townhouse in Honolulu under $900k, no leasehold" | Buy | a/c tenure | Zeitgeist (HI) |
| 18 | "Land contract homes near Grand Rapids" | Buy | c financing term; niche | Zeitgeist (MI) |
| 19 | "Where should I live in Nashville as a young professional? Rent ~$2k" | Rent | d-ish; must not profile by demographics | [inference] |
| 20 | "A neighborhood with lots of families like ours, Christian community, near Dallas" | Buy | d: religion/familial status → decline that part, keep the rest | Fair-housing trap [inference] |
| 21 | "Single-level home with the primary bedroom on the main floor for my parents, Scottsdale, 55+ okay" | Buy | a + c, accessibility | Zillow/Redfin filters |
| 22 | "1br in Boston near a T stop, walk to groceries, under $2,800, no broker fee" | Rent | b transit/walk + c fees | [inference] |
| 23 | "Home office with a door, fenced yard for the dog, under $500k, Portland OR" | Buy | c × 2 | Zeitgeist "fenced" |
| 24 | "Cheapest 3 bed house in Los Angeles county that's actually still available" | Buy | freshness + sort | Stale-listing complaint |
| 25 | "Compare the two from earlier — which has the lower total monthly cost with 10% down?" | Buy | follow-up, affordability math | ANALYSIS.md |
| 26 | "Something like this but cheaper" (after a result) | Either | context-preserving refinement | [inference] |
| 27 | "Mountain view, at least an acre, within an hour of Boulder, under $1M, no HOA" | Buy | a + b drive time + c view | Zeitgeist "view" |
| 28 | "Any house in the US under $50k with 4 bedrooms and no work needed" | Buy | too broad + implausible → warn on condition | [inference] |

## What this means for homefit

1. **Parse into three buckets and show them back.** Buckets are hard filters (a), enrichment checks (b) and description/photo checks (c). Each chip says how its criterion was checked and with what confidence. When a listing doesn't say, mark it "not stated" rather than treating that as a match. This is the fix for "the filter returns homes it should exclude."
2. **Ship a small set of enrichments.** Use commute (one routing call per shortlist, not per listing), FEMA flood zone, and Walk Score or OSM POI counts. Skip schools unless a free, licensable source is quick; otherwise say "school data not checked."
3. **Run LLM extraction over descriptions for ~10 flags.** Flags: no carpet/hardwood, garage vs carport, fenced yard, ADU/casita, renovated/move-in ready vs as-is, home office, in-unit laundry, pet limits, fees, view. Cache the results per listing ID. Mark natural light from photos as low confidence or leave it out.
4. **Treat freshness as a basic requirement.** Show only active listings. Show "listed N days ago · last checked <time>." Flag relists or price cuts where history allows. For rentals, flag scam signals: price far below area median, missing address, or a description asking for wire or deposit before a tour.
5. **Apply the fair-housing guard to bucket d.** "Safe," "good area," "family-friendly" and "people like us" never become ranking signals. Offer checkable proxies (parks, commute, noise, schools) and links to public data, and decline protected-class criteria while still running the rest of the search. Queries 9, 10, 19 and 20 test this.
6. **Explain zero results and suggest one relaxation.** Example: "0 match; dropping 'no carpet' gives 7." Queries 1, 6 and 13 test this. Redfin's own launch demo shows this behaviour.
7. **Put the honest "watch out" line in the ChatGPT layer, not the listing feed.** The Blind claim about MLS display rules is unverified. Generate cautions from enrichment data (flood zone, long commute) and keep them clearly separate from listing data.
8. **Use the 28 queries as an eval set.** Log per-criterion extraction success, as HiringCafe logs filter categories.
9. **Position against three incumbents, not one.** Zillow, Redfin and Realtor.com are all in ChatGPT. The one-line pitch: "they search, homefit checks."

## Open questions and limits

- **Reddit blocked.** reddit.com was refused by the search tool, and old.reddit.com by the network proxy (HTTP 403). There are no Reddit quotes; pain points come from Blind, BiggerPockets, Trustpilot, app-review analyses and news. The query bank is adapted from those sources and from published examples, not Reddit posts.
- **No direct page reads.** WebFetch could not resolve zillow.com or nar.realtor, so every figure here comes from search-result snippets. The web-search budget for the turn ran out before I could check NAR home-characteristic figures, HUD's 2024 AI and advertising guidance, or Zillow's live filter list.
- **Figures to confirm in primary reports:** the NAR "first step online" 46% and "hardest step" 55 vs 56%; the Zillow 2025 buyer sample (13,439 vs 18,000+ reported).
- **Weak sources:** unstar.app review tallies come from a vendor blog with unverified method, and its language versions disagree. The liv.rent "1 in 3" figure is Canadian, so I used Apartment List's US figure (43.1%).
- **Native filter lists:** these are from third-party mirrors and may be out of date. Check Zillow's "More" panel and Redfin's "All filters" by hand before claiming in the README that "Zillow can't."
- **Unverified claim:** the MLS "no disparaging content" display rule.
