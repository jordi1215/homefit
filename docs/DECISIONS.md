# Why each choice was made

A decision log for passes 12 to 18, built Dec 10 and 11. Each decision names the research under it, or says plainly that there is none.

Two research sets exist and they are not equally strong. `notes/research/` (Dec 9) says on its own first page that almost every page fetch was blocked, so most of its sourced claims are search snippets. `docs/handoff/research/` (PR #19, on the `handoff-notes` branch, not in this tree) was read from live pages. Both tag claims `[sourced]` or `[inference]`, and the tags below are copied, never upgraded.

## The decisions

**Commute model, pass 12.** Drive time is now 1.3 times the straight line, 5 km of city streets then freeway speed, pinned to six real city pairs. The old flat 35 km/h called a 26 minute drive 50 minutes, so every commute filter ran twice as strict as asked.
**Partly supported.** `04-user-needs.md` §4 row 8 ranks commute a top criterion, "31% buyers; frequently requested filter" `[sourced]`, and its pain-point table counts "37 of ~380 recent negative Zillow reviews" about filters that fail to exclude `[sourced]`. The same row prescribes "b (routing API)" and `03-enrichment.md` recommends Mapbox's matrix `[inference]`. Jordi's no-keys rule ruled that out, so the constants come from Uber's published averages, outside both research sets.

**Real-data plan, pass 13.** `docs/REAL-DATA-PLAN.md`: parcel rolls to find likely rentals, owners mapped to managers and managers to their software, first-party ingest with permission, the MLS through a brokerage for sale listings.
**Supported.** `handoff/05-first-party-sources.md` §1 fetched Buildium's "documented public MITS XML feed" once for nine properties and calls it the "Best first-party candidate" (page read). `handoff/06-rentcast-sources.md` quotes RentCast, "we do not retrieve our property listing data directly from the MLS". The principle is `07-judging.md` §4, "Source-of-truth data" `[sourced]`. The plan marks its own load-bearing facts *to check*, and Jordi asked for the document, so research supplied the content and not the priority.

**RentCast snapshot loader, pass 14.** A one-time fetch capped at 10 attempts counted before each call, key from the environment only, no RentCast call at request time.
**Supported in design, unproven in use.** `handoff/04-real-data-options.md` §1 ranks this exact shape first, "One-time RentCast snapshot, fetched locally by Jordi with a hard in-code call cap... Runtime never calls RentCast and holds no key", and `handoff/03-real-data.md` says "no hard cap and no way to turn overages off. The cap has to be in our code." No key has been used, so no real listing has passed through it. That research also says the data has "no photos, no description text, no amenities and no pet policy", and nobody has seen how the receipt reads when most tags come back not stated.

**Inline price-pin map, pass 15.** Results open with a short price-pin map over the cards, from the same drawing code as the fullscreen map.
**Partly supported.** `handoff/02-competitor-apps-ux.md` §0 finding 1 says "The first response is a map plus a row of listing cards, not a text answer", documented for Zillow only from one March 2026 screenshot, and `handoff/pass-rules.md` queued it as a "Candidate gap: our map is fullscreen-only". Against that, `07-judging.md` §5 criterion 3 describes the target as "Inline carousel of 3–8 cards, then a fullscreen map and list" `[inference]`, and `ANALYSIS.md` §5 quotes OpenAI's guidelines, "Start with the smallest display mode that works" `[fact]`. One screenshot of one competitor is thin evidence for leading with a map, and nobody has seen this map in ChatGPT.

**Logging, /health and "What I'd measure", pass 16.** One JSON line per tool call from closed-set fields only, a `/health` that names the loaded snapshot, and a README table mapping each field to a metric.
**Supported**, the closest match of anything tonight. `07-judging.md` §4 says "The ChatGPT app logs tool success, result counts and filter categories to PostHog" `[sourced]` and instructs "Log tool name, success, result count and the filter categories used (not the raw prompt)". Criterion 5 names "a health endpoint" as evidence, and the checklist asks you to "Say what you'd measure: tool success, result counts, zero-result rate, refinement rate, clicks to listing" `[inference]`. Clicks still cannot be measured, and nothing aggregates the lines.

**Query bank and README write-up, pass 17.** `docs/QUERY-BANK.md` is generated from the real search over 25 research requests and guarded by a drift test. The README gained the portal comparison, the business model and the cut list.
**Supported.** `07-judging.md` §5 criterion 1 wants "a table in the README of 15+ test prompts and how each was handled", §2 wants "I tested these 15 real prompts, these 4 failed, here is what I changed" `[inference]`, and the checklist asks for the table, the cut list and monetization "in 2–3 sentences". Each row hand-writes the tool input, so the table measures the search and not ChatGPT's extraction, which is the 25% criterion, and the portal comparison rests on press coverage rather than running Zillow's app on the same prompt.

**Year built and days on market filters, pass 18.** Two hard filters, each with a receipt line, a chip, a near-miss label and a single-filter drop.
**Supported, with half of each request unanswered.** `04-user-needs.md` §4 row 16 lists "Days on market / freshness / price cuts | Stale-listing complaints" `[sourced]`, and query-bank rows 15 and 16 ask for both (row 15's phrasing is `[inference]`, row 16's traces to price-history complaints). `02-listing-data.md` §1 confirms a real feed carries `daysOnMarket` and `yearBuilt` `[sourced]`. Row 16 also wants homes that "dropped their price at least twice", and there is no price history in the data. Row 15's "move-in ready" needs description text.

**CI workflow, `.github/workflows/test.yml`.** Every pull request and push to main installs Chromium, runs the full suite and uploads `docs/screens/`.
**Not from the research.** Neither set mentions CI. The reason is local: the widget tests cannot run in this cloud sandbox. Measured here tonight, `npm test` reports 228 passed, 45 skipped, and exits 1 at `chromium.launch()`. CI is now the only place the widget layer runs at all.

## Where Ali would likely push back

1. **It still runs on invented homes.** His red-flag list opens with "Fake or seeded listings", and criterion 2 (20%) wants "Only real listings from a licensed source". The loader is capped and tested but has never had a key, so he opens an app of 123 synthetic listings. The honest receipt sits on data that is dishonest in the way he names first.
2. **Nobody has looked at tonight's work.** The only live ChatGPT run was Dec 10, before all seven passes. Passes 15 and 18 record that the widget tests did not run and no screenshot was regenerated, and the committed screenshots still show a list with no map. Criterion 3 is 20% and its evidence is "screenshots in ChatGPT web and mobile".
3. **The README doubled tonight**, from about 1,200 words to about 2,650. He asks for the URL and the three-step add "at the very top" and monetization in "2–3 sentences". A reviewer may not reach the good parts.
4. **The loop was code to code.** 07 reads his own story as "ship a crude version, put it in front of real users, iterate on their complaints" `[inference]`. The query bank is the closest thing here to a user, and it simulates the model's half of the job.
5. **The headline is still not his own core technique.** 07 says to "Treat 'extract facts from the description text' as the headline feature." homefit answers with 19 of 25 requests marked not checked. The reason is sound, since RentCast carries no description, but the demo data is synthetic anyway, so the generator could have carried description text.
6. **Some choices rest on a rubric nobody at HiringCafe wrote.** 07 says "These weights are my estimate, not Ali's". The README's claim that the log fields are "the same signals HiringCafe's own ChatGPT app reports" rests on a privacy policy read through snippets. "The signals its privacy policy names" is the claim that holds.

## Gaps the research says matter that nothing tonight addressed

From 07's rubric table and submission checklist.

- **Criteria understanding, 25%.** No Loom. Nothing measures ChatGPT's own parsing, because every query-bank row hand-writes the tool input.
- **Honest and fresh results, 20%.** No real listing has entered the app. Flood zones are demo values, not a FEMA query. No card carries a source link, which is also why clicks cannot be measured.
- **ChatGPT-native UX, 20%.** No ChatGPT mobile screenshots, and no screenshot of the inline map at all. Where ChatGPT reads `preferredDisplayMode` is unverified.
- **Product judgment, 15%.** Mostly closed tonight. The "vs Zillow" line has never been checked by running Zillow's app on the same prompt.
- **Reliability, 10%.** No quota-exhaustion or rate-limit message. Criterion 5's "p50 under 3 s" is unmeasured end to end, since `duration_ms` misses the cold start. The Dec 15 widget-origin allowlist is unsettled. Nothing arranges to "Keep it running for at least two weeks after submission". The pre-flight from a fresh ChatGPT account has not run, and today is the due date.
- **Engineering quality, 10%.** Closed enough. No alerting, and nothing aggregates the log lines.
- **Loom checklist, all five beats unrecorded.** A messy opening prompt, chips and a watch-out, a refine and a compare turn, a zero-results recovery and a fair-housing turn, ten seconds of Zillow.
- **Queue item 9(d) is still open** in `handoff/pass-rules.md`: recheck the plugin logo in ChatGPT, run "safe neighborhood in austin" with homefit selected, and read the model's text after a chip tap.

## Recommended next work, ranked by what Ali would weigh most

1. **Run passes 12 to 18 in ChatGPT, on web and mobile, and regenerate `docs/screens/`.** Criterion 3 (20%) asks for these screenshots, seven passes have landed since the only live run, and it closes queue item 9(d). Needs the box session signed in to Jordi's ChatGPT, or Jordi. Impossible from this cloud machine, which has no browser and no account.
2. **Record the 2 to 3 minute Loom.** 07 says the submission is a URL, a Loom and a README, and the Loom is the only evidence for criteria understanding (25%) and most of the UX score (20%). Jordi only.
3. **Get real listings in.** Either run the built loader once with a free RentCast key, the handoff research's top-ranked option, or add HUD FY2027 Fair Market Rents as real aggregate context, which queue item #10 lists as the optional follow-on and which needs no listing license. Criterion 2 is 20%. Jordi makes the key and runs one command, then an agent fixes the mapping. An agent can attempt the HUD download from here, subject to the proxy.
4. **Write the quota-exhaustion and failure copy, and measure p50 properly.** Criterion 5 (10%) names both, and today the only error a user meets is `place_not_covered`. An agent can write the copy and time the handlers here. The end-to-end number needs the deployment.
5. **Cut the README to a three-minute read**, URL and three-step add first, measurement detail moved into a doc. Criterion 4 (15%) is judged on the README, which doubled tonight. An agent can do this here.
6. **Give the demo listings description text and extract tags from it** on the code path a real feed would use, labelled as synthetic. It is the heaviest-weight gap an agent can close from here, since it speaks to criteria understanding (25%) and to 07's headline-feature instruction, and it would move most of the 19 not-checked rows. It is also the largest diff on this list, so it belongs after the submission is safe, and `SUMMARY.md` warns "Don't fake it", so the README would have to say the text is made up.
