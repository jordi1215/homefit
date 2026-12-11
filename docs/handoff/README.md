# homefit handoff

Notes for the next Claude Code agent taking over homefit. Written Dec 10, 2026 by Jordi's box agent. Main was at `52a90aa` (PRs #1–#18 merged).

Read in this order: this file, [`../DESIGN.md`](../DESIGN.md), [`pass-rules.md`](pass-rules.md), [`../../CHANGELOG.md`](../../CHANGELOG.md), then `research/` as needed.

## What homefit is

Jordi Ramos's HiringCafe take-home: a ChatGPT app (Apps SDK / MCP server plus widgets) that finds US homes, rentals or for sale, matching whatever the user asks for.

- Due Fri Dec 11, 2026. Jordi submits it himself.
- The grader cares most about how it feels to use inside ChatGPT for someone actually looking for a home.

## Current state

- Live at `https://homefit-theta.vercel.app/mcp`: a stateless streamable HTTP MCP server on Vercel (Hobby, free; project `homefit`). Other aliases sit behind Vercel Auth and return 401.
- Tools: `search_homes` (with `must_have_strict` and near misses), `get_home`, `compare_homes`, `estimate_monthly_cost`.
- Every search returns a receipt that marks each criterion applied, approximated, not stated or declined. That receipt is the headline feature.
- Widget: MCP Apps resource, mime `text/html;profile=mcp-app`, linked with `_meta.ui.resourceUri`. Pinned to `@modelcontextprotocol/ext-apps` 1.7.5, `@modelcontextprotocol/sdk` 1.32.2, zod 3. Don't upgrade to ext-apps 2.x.
- Data: 123 synthetic demo listings in Austin, TX and the SF Peninsula, labeled "Demo data".
- Tests: `npm test` runs the widget build, typecheck and vitest. 216/216 in 13 files pass on main.
- Pass 11 (last pass) fixed stale model text after in-widget taps (the widget now posts updated model context after a re-run), served an icon at `/icon.png` and `/favicon.ico`, added per-filter near-miss counts (`single_changes`), and put "Allow homes that don't say" before "Show cheaper".
- Pass history, with what changed and why: [`CHANGELOG.md`](../../CHANGELOG.md).

## How to test in ChatGPT

From the repo README's "For reviewers" section:

1. In ChatGPT web, go to Plugins, select +, then **Add custom MCP server**.
2. Enter a name, paste `https://homefit-theta.vercel.app/mcp`, choose no authentication, accept the risk warning, select **Create as a plugin**.
3. In a new chat, type `@homefit` and ask.

The homefit plugin already exists on Jordi's account (adding it again returns a 409 duplicate). Use `@homefit` in a new chat and don't change ChatGPT account settings. Without `@homefit` selected, ChatGPT may answer with web search instead.

Asks to try:

1. "Find a 2-bed rental in Austin under $2,600 that allows dogs and has in-unit laundry. A fenced yard would be nice. Safe neighborhood, lots of natural light." Cards plus receipt; "safe neighborhood" is declined (fair housing), "natural light" is marked not checked.
2. "Compare the top 3." Side by side, with a verdict and what each home gives up.
3. "Tell me more about 4508 Gattis School Rd." Monthly cost and every check with its source.
4. "A 3-bed house to buy in San Mateo under $1.6M, within 25 minutes of Stanford." No exact matches, so it shows the closest homes, what each misses, and which filters to drop.

Without ChatGPT: `npm run dev` (server at `http://127.0.0.1:3000/mcp`), `npx @modelcontextprotocol/inspector` with Streamable HTTP, or `npm run harness` and open `http://127.0.0.1:4000/` to see the widget.

## What's left, in priority order

1. **9b, commute realism.** The San Mateo near misses say about 50 min to Stanford; the real drive is about 20–25 min. Check the road factor and speed in the commute estimate against a few known Bay Area and Austin pairs, fix, pin with unit tests.
2. **Live ChatGPT rechecks (9d):** the logo shows on the plugin chip; "a safe neighborhood in austin" with `@homefit` selected; ChatGPT's text updates after a yard chip tap (pass 11 fix, not yet confirmed live).
3. **Inline price-pin map** above the cards. The map is fullscreen-only today; Zillow's first response is a price-pin map plus cards (research/02).
4. **#10, real data.** See the next section. The snapshot loader, the 10-call cap and the demo fallback can be built and unit-tested with a mocked fetch before any key exists.
5. **#11, README "Future direction: real data at scale" section,** linked from DESIGN.md. Content is spelled out in pass-rules.md #11 and its addendum. Docs only.

## Real-data decision state

- **No scraping.** Zillow, Redfin, Realtor.com, Apartments.com and Craigslist ban it in their terms; AppFolio's listings terms ban robots; RentCafe/Yardi and Entrata return Cloudflare 403s and need paid feeds; RealPage bans it; the big builders ban scraping or republishing. Brokerage IDX is licensed to brokers only. Details: research/04 and research/05.
- **Plan:** a one-time RentCast snapshot from the free Developer plan.
  - A fetch script reads the key only from env `RENTCAST_API_KEY`, with a hard cap of 10 call attempts in code (count attempts before each request, not just 200s).
  - The key never goes to Vercel. Production never calls RentCast; it serves only the trimmed snapshot (fields the app shows) and falls back to the labeled "Demo data" when there's no snapshot.
  - Don't commit raw dumps. RentCast API terms §2(iii) require measures against others scraping it through the app.
  - 500 listings per call is a sample of the newest-seen listings, not the whole metro.
  - Credit the data "via RentCast API". Never imply MLS licensing.
- **Optional add-on:** a small Buildium public XML pull for Austin. The feed is `<sub>.managebuilding.com/Resident/PublicPages/XMLRentals.ashx`; about 10 managers, one fetch each, a link back to every listing. It has no lat/lng, so geocode. Research found 5 Austin manager sites by search. Run it from Jordi's machine, not Vercel.
- **Photos:** never copied. Show none, or hotlink one thumbnail with the manager's name and a source link, which needs `_meta.ui.csp.resourceDomains`.
- **Fallback with no sign-up:** keep demo listings and add real aggregate context such as HUD FY2027 Fair Market Rents (research/04).
- **Status:** Jordi said he'll sign up for RentCast and provide the key. It hasn't arrived. He hasn't confirmed RentCast plus Buildium, but it's the leading plan. Not verified: whether RentCast asks for a card at sign-up (overage is $0.20 a call, which the 10-call cap guards against).

## Jordi's steering and concerns

- The ChatGPT feel matters most. Judge every change by how it feels to someone actually looking for a home.
- Use real data, not demo data. I asked why we were using demo data at all.
- I want a HiringCafe-style approach. HiringCafe scrapes companies' own career sites so postings are accurate, deduplicated and free of ghost jobs. I asked whether we could read apartment complexes' own sites, and whether there's an equivalent for homes for sale. Answer so far: for rentals, the first-party layer is property management software (Buildium's public XML is the clean one); for sale, the source of truth is the MLS, and only builders list their own inventory, but their terms forbid reuse.
- I asked why we can't do what RentCast does long term. RentCast says its listings come "from various public sources, including online feeds, records and directories" and not directly from the MLS (research/06). The legit long-term route is syndication partnerships with property management platforms for rentals (AppFolio and Buildium already push MITS feeds to Zillow, Apartments.com and others), MLS access through a broker for sales, and county records to fill gaps. Put this in the writeup as future direction (#11).
- Stay legal. The big sites' terms ban scraping.
- Free only. No spending or paid plans without my yes.
- I submit the take-home myself. Don't contact HiringCafe or anyone outside.
- Secrets go in env vars only, never in the repo or chat.
- Work in poteto mode with pstack. Every Claude Code prompt starts with `/pstack:poteto-mode` plus a fallback line restating the poteto rules: one job, small verified diffs, unslopped prose, prove it works before calling it done.
- Use feature branches and PRs. Merging into main is allowed for this repo.
- Log every pass in CHANGELOG.md: what changed and why.
- Never block on me. Ask me only for a sign-in, a key, a paid plan or a choice of taste; set that item aside and keep building.
- Usage caps: Claude at most 64% of the week through Thursday and 78% Friday (resets Fri Dec 11, 7 PM PT). One session per pass, no fan-outs.

## Design and inputs

- [`docs/DESIGN.md`](../DESIGN.md) is the merged design, including the 15 disagreements between the three inputs and how each was settled.
- Two original inputs aren't in the repo: the Google Slides deck "ChatGPT Home Search App Market Research" (id `1oMG7t4HULNv4vTNBJlpvFBPm2Ui_00AqcUD6XZLEtGY`, Jordi's personal Drive) and the "ChatGPT Home Search App: Take-Home Research" Page from Jordi's research agent. Their findings are merged into DESIGN.md and `research/`.
- The third input was branch `claude/nifty-carson-fmzo6c` in this repo; its research is in [`notes/research/`](../../notes/research/) and [`notes/ANALYSIS.md`](../../notes/ANALYSIS.md).

`research/`:

- [01-apps-sdk-widgets.md](research/01-apps-sdk-widgets.md): MCP Apps platform, mime types, CSP, the verified TS example.
- [02-competitor-apps-ux.md](research/02-competitor-apps-ux.md): Zillow, Redfin, Realtor.com and others in ChatGPT; what to copy and what to beat.
- [03-real-data.md](research/03-real-data.md): RentCast API details and other data options.
- [04-real-data-options.md](research/04-real-data-options.md): why not scrape, the snapshot plan, fallbacks.
- [05-first-party-sources.md](research/05-first-party-sources.md): Buildium, AppFolio, RentCafe, builders.
- [06-rentcast-sources.md](research/06-rentcast-sources.md): what RentCast says about its sources; syndication.

The research files mention raw page copies (`raw/`, `raw04/`, ...) under a box-only folder. Those are copies of third-party pages and aren't in the repo.

## Known gotchas

- `npm test` regenerates `docs/screens/*.png`. Run `git checkout -- docs/screens` before switching branches unless you meant to update them.
- Cloud claude.ai sessions ignore repo-level `.claude/settings.json` marketplaces (main has no `.claude/` folder today). pstack (marketplace `cursor/plugins`, plugin `pstack@cursor-plugins`, v0.15.51) is added at Jordi's claude.ai account level instead. Pass 11 was the first session where `/pstack:poteto-mode` loaded; keep the fallback line anyway.
- Auto-sync for pstack is off; updates need a manual "Check for updates".
- Dec 15: the widget iframe origin becomes a hash of the server URL and storage resets. Don't rely on widget localStorage or hardcode the old origin.
