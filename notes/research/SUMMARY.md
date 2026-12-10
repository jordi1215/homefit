# Research summary: what to build, and why

Research run on Dec 9, 2026, for the homefit take-home (due Fri Dec 11). There are eight area files next to this one. Every claim in them is tagged **[sourced]** with a link, or **[inference]**. This summary cites the area file for each point; follow it there for the links.

> **Read this first: how reliable this is.** This session's network blocked direct page fetches for almost every site (OpenAI docs, RentCast, HUD, Zillow, NAR, Reddit). Only github.com loaded. Most [sourced] claims therefore come from **search-result snippets**, not pages we opened, and each file says so. The web-search budget also ran out near the end. Before you quote a number or a rule in the README, re-check it on the live page. The items most worth re-checking are marked ⚠️ below.

## Top 10 findings

1. **Zillow is no longer the only real estate app in ChatGPT.** Redfin (Feb 2026), Realtor.com (Mar 2026) and Apartments.com (Aug 2026) have joined it, and Zillow is now in Claude too. `notes/ANALYSIS.md` is out of date on this point. Every one of these apps is built to send users back to its own site, agents or lender. **[sourced]** — `05-competitors.md`, `04-user-needs.md`
   - Positioning: don't pitch "a better Zillow app". Pitch **"they search, homefit checks."** It ranks by fit, shows its work, and never sells you an agent. **[inference]**

2. **The number-one user problem is the gap between what people ask for and what search can express or verify.**
   - 56% of buyers say finding the right property is the hardest step (NAR 2025). **[sourced]**
   - Users complain that filters return homes they should exclude. **[sourced]**
   - Already-sold "ghost" listings are the loudest single complaint. **[sourced]**
   - — `04-user-needs.md`

3. **RentCast is the only licensed, instant, free-to-start, nationwide source covering both sale and rent.**
   - The free tier is 50 requests a month, but each request returns up to 500 listings, and overage is billed rather than capped. **[sourced, snippets]**
   - ⚠️ It **almost certainly has no photos and probably no description text.** **[sourced/inference]**
   - One test call settles this, and the build depends on the answer. — `02-listing-data.md`, `03-enrichment.md`

4. **No photos means card images have to come from somewhere else.**
   - Options: Street View Static (10k free a month, labelled "not a listing photo"), or a Mapbox static satellite or map image. **[sourced]**
   - ⚠️ Google's terms forbid using Google Maps content "in conjunction with a non-Google map". Using Street View or Google routing next to a Mapbox or Leaflet map is a terms risk. **[sourced]**
   - So pick one vendor for everything. My recommendation is Mapbox throughout: map, geocoding, drive-time matrix and static card image. **[inference]** — `02`, `03`

5. **FEMA flood zone is the highest-value enrichment for the effort, and the clearest gap against competitors.**
   - Free, keyless point query against the FEMA national flood map (NFHL). **[sourced]**
   - Zillow pulled its First Street climate-risk scores in late 2025 after objections from California MLSs. **[sourced]**
   - No ChatGPT real-estate app documents a risk filter. **[sourced]**
   - — `03-enrichment.md`, `05-competitors.md`

6. ⚠️ **Getting Ali into the app is the biggest delivery risk.**
   - Help-page snippets say adding a custom MCP server to ChatGPT is for **Business/Enterprise/Edu, on the web**. Sources disagree about Plus and Pro, Free can't do it, and it doesn't work on mobile. **[sourced, snippets]**
   - Fallback: Claude takes a custom connector by URL on every plan (including Free) and renders the same MCP App. **[sourced]**
   - Directory review takes about 8 days at the median, so don't submit for this deadline. **[sourced, snippets]**
   - — `01-chatgpt-platform.md`

7. **Platform shape is settled.**
   - The app is built to the MCP Apps standard (`ui://` resource with `text/html;profile=mcp-app`, `_meta.ui.resourceUri`, `ui/*` messages) over stateless Streamable HTTP. **[sourced]**
   - Split data tools from a render tool, and pass the render tool listing IDs only. OpenAI's own example is a property map. **[sourced]**
   - Set `readOnlyHint`, `destructiveHint` and `openWorldHint` explicitly; missing hints block submission. **[sourced]**
   - Declare exact image and tile domains in `_meta.ui.csp`. **[sourced]**
   - Widgets move to an origin derived from the server URL by Dec 15, so **freeze the production URL early**. **[sourced]**
   - — `01-chatgpt-platform.md`

8. **Fair housing: filter on the home and on places the user names, never on people.**
   - HUD withdrew its 2024 AI-advertising guidance (effective Sept 2025). Its Apr 2026 letter says sharing crime and school data truthfully isn't steering by itself, but that doesn't bind courts or states. So build to the statute and state law. **[sourced, secondary]**
   - Decline people-criteria ("safe", "family-friendly", "people like us") in one line, offer checkable features, keep running the rest of the search, and include no crime filter. **[inference]**
   - — `06-fair-housing.md`

9. **Copy HiringCafe's own app shape.** It has two read-only public tools (search with rich typed filters, plus details), no login, and receives only structured criteria. **[sourced]** Ali started HiringCafe "to crack down on ghost jobs" **[sourced]**, so freshness on every card is the on-brand signal. — `07-judging.md`

10. **Monetization: keep it to a README paragraph.**
    - OpenAI bans ads in plugins and in-chat subscriptions. **[sourced]**
    - Referral fees to agents or lenders run into real-estate referral-fee law (RESPA Section 8). **[sourced]**
    - Recommended line: free search, ranking never for sale, later a flat-fee insights tool for listing agents. **[inference]**
    - — `08-monetization.md`

## Recommended build scope (1.5 days) [inference]

**Tools:**
- `search_homes(criteria)` returns `applied_filters`, `declined_criteria`, `relaxation_hint`, and up to 10 listings with `why_match` and `watch_out`.
- `get_home(id)`
- `compare_homes(ids)`
- `estimate_monthly_cost(id, down, rate)`
- `show_homes(ids, view)` as the render tool: carousel inline, map fullscreen.
- All tools are read-only, with no login.

**Data:**
- A RentCast snapshot of 4–6 metros, about 20 calls, stored locally.
- All filtering and ranking runs against the snapshot.
- Refresh it Thursday night, and keep a call counter.

**Enrichment, in this order:**
1. FEMA flood zone (about 2 hours).
2. Drive time to a named place (about 3 hours).
3. Itemized monthly cost (about 3 hours).
4. OpenStreetMap nearby places and busy-road distance (about 3 hours).
5. Wildfire risk and nearest schools only if time is left.

**Honesty layer:**
- Every enrichment returns `{value, source, as_of, status}`.
- A criterion that couldn't be checked shows as a grey "couldn't verify" chip and never hard-filters a listing.
- "Not stated in listing" is its own state.
- Every card shows source, days on market and when it was last checked.
- The results say how many stale listings were hidden.

**Conversation:**
- Show criteria back as chips: hard filter, ranking factor, or not applied.
- On zero results, suggest exactly one constraint to relax.
- Support "cheaper", "compare #2 and #4" and "monthly payment?" follow-ups.
- Spend polish time here before widget visuals.

**Cut, and explain why in the README:**
- Transit routing
- GreatSchools ratings (licensing)
- Walk Score
- Crime
- Noise maps
- First Street
- MLS feeds
- Directory submission

**Test set:** the 28-query bank in `04-user-needs.md`, logged per criterion, with failures and fixes shown in a README table.

**Demo moment:** "safe, kid-friendly area near my church, 3bd under $900k, not in a flood zone". It keeps the checkable criteria, declines "safe" gracefully, and shows the flood "watch out" line.

## Where the files disagree (resolved here)

- **Headline feature.**
  - The conflict: `07-judging.md` says extracting facts from the description should be the headline (it's HiringCafe's core technique). But `02` and `03` say RentCast probably returns no description.
  - Resolution: if the test call shows descriptions, make extraction the headline. If it doesn't, the headline is *verified checks* (flood, commute, monthly cost), and the README says plainly why extraction is out. Don't fake it. **[inference]**
- **Walk Score.** `04` suggests it; `03` cuts it because of branding rules and the wait for a key. Go with `03`: use OpenStreetMap nearby-place counts instead. **[inference]**
- **Card images.** `02` leans towards Street View and `03` towards Mapbox. Given Google's non-Google-map clause, use Mapbox throughout unless you choose Google for everything. **[inference]**
- **When Zillow pulled its climate scores** is given as Nov 2025 in one file and Dec 2025 in another. Check before quoting.

## Decisions for you in the morning

1. **Check your own ChatGPT plan** for adding a custom connector, and ask Ali which plan or workspace he'll test on. If neither works, make the Claude connector and the Loom the primary path.
2. **Sign up for RentCast and make 1–2 test calls.** They settle photos, description text and coordinates, and that decides the headline feature and the image approach. Consider paying about $74 for one month so the demo can't run out of quota.
3. **Choose your map vendor:** Mapbox (recommended) or Google for everything.
4. **Pick the snapshot metros.** For example SF Peninsula (for the Caltrain example), Austin, Denver, Raleigh, Phoenix.
5. **Update or drop the "Zillow is the only real estate app" claim** in `notes/ANALYSIS.md`.
6. **Branch.** These notes are on `claude/nifty-carson-fmzo6c`, not `main`. Merge them only if you're comfortable with them living in `main`'s history.
7. **Optional:** to check the ⚠️ items against primary pages, allow these hosts in the session's network settings: developers.openai.com, help.openai.com, developers.rentcast.io, hud.gov, federalregister.gov, zillowgroup.com, nar.realtor, reddit.com.

## Gaps this run couldn't fill

- **No Reddit material.** Reddit was blocked, so the pain points come from Blind, BiggerPockets, app-review analyses and surveys. The query bank isn't drawn from real Reddit posts.
- **Not checked at all:**
  - Homes.com's "your listing, your lead" model.
  - How Redfin, Realtor.com and Trulia handle crime and school data.
  - The live Zillow and Redfin filter lists. Check them by hand before claiming "Zillow can't".
  - Nothing public from Ali about ChatGPT apps or take-homes, so the rubric weights in `07-judging.md` are inference.
- **Disputed:** exactly which filters Zillow's ChatGPT app exposes. A five-minute hands-on test would settle it.
