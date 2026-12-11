# How the Zillow, Redfin and Realtor.com ChatGPT apps actually feel to use

UX research brief for **homefit** (Jordi Ramos's HiringCafe take-home: a ChatGPT app that finds US homes matching any user criteria).
Written Dec 9, 2026 (Pacific). Research by the Research agents bot for Jordi.

**How to read this.** Every claim has a URL and a date. Each is tagged by how strong the evidence is:

- **[Hands-on]** — a person used the app and described or showed it.
- **[Company]** — the company's own announcement or FAQ. This says what it intends, not what a user sees.
- **[Second-hand]** — a review that read docs or other reviews, or a vendor with a stake in the answer.
- **[Thin]** — one snippet or one commenter. Treat it as a lead, not a finding.

**No one on this project has opened these apps.** I have no ChatGPT login on the box. Redfin and Realtor.com have **no published hands-on review I could find**. Section 7 lists exactly what to test first.

---

## 0. The five findings that matter most

1. **The first response is a map plus a row of listing cards, not a text answer.** This is documented for Zillow only. A March 2026 screenshot shows price pins on a dark map and cards with price, beds, baths, sqft, "Active" and "Listing provided by NWMLS". [Online Marketplaces PDF, p.28, Mar 2026]
2. **Filters are visible but not editable by click in Zillow.** The app shows the filters it applied, and you change them by typing more chat. [Bullseye, Nov 16, 2025]
3. **Soft criteria get dropped without a word.** The only large published test (22 interfaces, Jan–Feb 2026) found silently ignored parameters were the most common failure. Average accuracy was 34%. [Online Marketplaces, Mar 2026] **The Zillow and Redfin apps were probably not in that test as ChatGPT apps** (see 5.1).
4. **Every incumbent hands off to its own site for the transaction.** Zillow sends you to a listing page with the tour form open. Redfin sends you to Redfin's agents and financing. Realtor.com shows only previews and sends criteria to its site. Apartments.com is the exception for rentals and books tours in chat. [Company sources, 3.1–3.5]
5. **Evidence from real users is thin.** I found no Reddit or X thread with a first-person account of using any of these apps. The user-voice evidence is a handful of blog posts, one forum thread, one podcast anecdote and two benchmark-style editorial scores (some of which are doc-only).

---

## 1. Method and gaps

| Source type | What I did | Result |
|---|---|---|
| Company announcements and FAQs | Read Zillow, Redfin, Realtor.com, CoStar and TurboHome posts | Good for intended behavior and handoff |
| Hands-on reviews | Read Bullseye, Real Estate News, ChatGPTAppsRank, SlashGear, a YouTube tutorial (via search transcript), a podcast transcript | Zillow only; mostly shallow |
| Benchmark | Read the full Online Marketplaces PDF (35 pp.) and viewed the ranking and example screenshots | Strong on the failure mode, weak on US apps |
| Reddit | Searched; two thread pages were fetched | Pages gave only the original post. Reddit returned 403 to a direct fetch, so comment threads were not readable beyond search snippets |
| X (full-archive search, read-only) | Two queries from Oct 2025 to Dec 2026 | No first-person user reviews. Only a self-interested agent post about the 25% claim |
| Bullseye page | WebFetch and curl returned **503** | I used the excerpt that came back through web search. Re-read the full page if you want the screenshots |

---

## 2. Setup and invocation (all ChatGPT apps)

- **Zillow:** the app must be connected to the ChatGPT account first. It does not need a Zillow login. Starting a prompt with the word "Zillow" invokes it, and ChatGPT may also suggest it unprompted. [Zillow FAQ, Oct 9, 2025; Bullseye, Nov 16, 2025] [Company + Hands-on]
- **Redfin:** connect from Settings → Apps → Explore apps, then click "start chat" in the app view. [Redfin, Feb 6, 2026] [Company] No sign-in is needed, per ChatGPTAppsRank, which is doc-verified and not hands-on. [chatgptappsrank.com/apps/redfin, checked Aug 24, 2026] [Second-hand]
- **Realtor.com:** Settings → Apps → search; prompt "Hey @Realtor.com, help me figure out my budget for a home." [Realtor.com blog, Mar 30, 2026] [Company]
- **Apartments.com:** type `@Apartments.com`. [Business Wire, Sep 8, 2026] [Company]
- **Cost to try:** Zillow says it is open to logged-in US users on Free, Plus and Pro. [Zillow, Oct 6, 2025]

**Implication for homefit:** the app has to survive a cold start. The user connects it, has no account and has no idea what to type. Realtor.com's blog and Zillow's press releases both ship example prompts for that reason.

---

## 3. App by app

### 3.1 Zillow (live Oct 6, 2025; the most documented)

**First response after "Zillow, show me homes for sale in Kansas City…"**

- **A map with price pins and a row of listing cards.**
  - Real Estate News tested "Zillow, please show me for-sale listings in Orlando, Florida, priced between $0 and $400K". ChatGPT displayed "a map with red, pinned listings and their prices." [Real Estate News, Oct 22, 2025] [Hands-on]
  - A screenshot in the Online Marketplaces report (Seattle, Mar 2026) shows cards reading **price · beds · baths · sqft · "Active" · address · "Listing provided by NWMLS"**. A line of ChatGPT prose sits under the map. [PDF p.28, Mar 2026] [Hands-on]
  - Bullseye describes an interactive carousel of listings with photos, prices, locations and links, plus the applied filters. [Bullseye, Nov 16, 2025, via excerpt] [Hands-on]
- **The widget holds a lot of data.** ChatGPT told Real Estate News the widget loaded "up to ~100 listings with full details like address, price, beds/baths, sqft, lot size, lat/long, home type/status, and the Zillow URL." It then exported them to CSV. [Real Estate News, Oct 22, 2025] [Hands-on]
  - This is why follow-ups feel contextual: the model can see what the widget loaded.
  - It also caused an MLS compliance dispute. One vendor blog reads Realtor.com's later preview-only design as a response to that backlash, which is that blog's inference, not Realtor.com's statement. [Pinova, Jul 2, 2026] (See 3.3.)
- **Sale versus rent is ambiguous.** For most queries users must say which. If it isn't clear the app defaults to for-sale, except in area-detail carousels that can show both. [Zillow, Oct 9, 2025] [Company]

**Map and fullscreen**

- At OpenAI DevDay on Oct 6, 2025 the Zillow demo went from an inline map of Pittsburgh homes to a fullscreen embedded Zillow view. [Simon Willison live blog, Oct 6, 2025] [Hands-on, on stage]
  - "Can you filter this to just the three bedroom homes with a yard?" updated the same map.
  - After selecting a property, "how close is this to a dog park?" was answered in regular chat text.
- A YouTube tutorial (search transcript; date not shown in the snippet) says it is "a little bit tricky to slide through." It adds that the best way to see all returned homes is to select one, and the others then appear in a list on the left. It also shows the applied filters. [YouTube, "Get the Most Out of the Zillow App in ChatGPT!"] [Hands-on, Thin: I read only the transcript excerpt]

**Follow-ups and refinement**

| Behavior | Evidence |
|---|---|
| It shows the filters it used, but you edit them only by typing | Bullseye: "Zillow shows you what filters are being used, but requires you to use natural language to update them." [Nov 16, 2025] |
| Follow-ups re-run the search with updated filters | Bullseye summary via search; tutorial: a 25-minute-walk-to-train follow-up cut the list to two homes, and the reviewer checked both in Google Maps. [YouTube] |
| Refining a result set works | DataCamp: follow-ups like "remove all those listings that are under 400k" or a neighborhood name work. [DataCamp, Oct 15, 2025] |
| "Find one with a finished basement" is an advertised follow-up | [Zillow, Oct 9, 2025] [Company] |
| Zero-result dead ends happen | A YouTube demo (Oct 12, 2025, search excerpt only): "near a park" worked, then adding three bedrooms returned "No homes matching your filters were found." [Thin] |
| ChatGPT, not Zillow, picks neighborhoods | For "show me neighborhoods…" queries ChatGPT names the neighborhoods and explains why, and Zillow returns data for them (up to 20 regions with for-sale and rental counts). [Bullseye] |
| It admits what it can't filter | In the Seattle screenshot ChatGPT says: "Zillow search doesn't let me directly filter listings by 'low flood risk,' so the safest way to confirm is to open each listing and check its flood-risk section." [PDF p.28, Mar 2026] This is ChatGPT's caveat, not a structured Zillow feature. |

**Supported filters** (Bullseye's tool list): price, bedrooms and bathrooms, property type, commute time or nearby location, monthly cost. Bullseye's example prompts include "Find ADA-compliant rentals in Austin." [Bullseye, Nov 16, 2025] The Oct 2026 Claude connector also covers recently sold homes, off-market lookup by address, Zestimate, comps and affordability. It cannot see saved homes or searches, and it cannot save or hide homes. [ActiveRain, Oct 21, 2026, summarizing Zillow's setup page] [Second-hand] Zillow says ChatGPT and Claude use the same MCP connection. [Zillow, Oct 21, 2026]

**Not covered in the first version:** new construction from builders, StreetEasy building pages, and Canada. [Zillow, Oct 9, 2025]

**Handoff to Zillow**

- Tours, agent contact and financing happen on Zillow. One click leaves ChatGPT "and go[es] straight to Zillow.com … like a home's detail page with the 'Request a tour' form open." [Zillow, Oct 6, 2025] [Company]
- A podcast guest (Sep 19, 2026) says he clicked "that green button to set up the home tour within the app and literally within two minutes an agent called me." Zillow's engineering chief said agents wouldn't necessarily know the lead came through ChatGPT. [Exa transcript of a Zillow podcast, Sep 19, 2026] [Hands-on, single anecdote] This conflicts with the "tours happen on Zillow" framing, so test where the tour form actually lives.
- Agents on the other side say tour and agent requests go into Zillow's usual lead routing, not necessarily to the listing agent. [Saige, Aug 10, 2026, updated Aug 30, 2026] [Second-hand, written for an agent-marketing audience]

**What reviewers and users liked**

- Plain-language criteria with no filter wrestling, plus "real listings, not AI-generated descriptions." [Tested Intelligence, Oct 5, 2026] Note that this site says it is a **"research-based review — we analyzed published specs, pricing, and user feedback"**, so it is not a hands-on test. [Second-hand]
- ChatGPTAppsRank gives it **76/100** ("recently tested", Jun 10, 2026). It ran one prompt, "Compare three 2-bedroom rentals in Austin under $2,800/month". Result: "a clean comparison with rent, sqft, and notable amenities." Also: "Tables render cleanly; deep details require a click-through." [chatgptappsrank.com/apps/zillow] [Hands-on, one prompt]
- An investor forum member got 58 vacant-lot results for a land query: "genuinely useful for narrowing a big list down fast." A reply says status and pricing can lag the MLS, so check anything you pursue. [REtipster Forum, Oct 19 and Nov 21, 2026] [Hands-on, Thin]
- The YouTube reviewer's core point: "The more clicks that you have to do, the less likely … the person is to do it." The chat version skips hunting for a garage checkbox. [YouTube tutorial]

**What reviewers and users complained about**

- **Missing listings.** An agent brokerage compared the app with its live MLS in East Baton Rouge Parish and found it showed about **75% of active listings** (it posted this Oct 7–8, 2025, one to two days after launch). [The W Group, Oct 8, 2025] [Second-hand: one area, one test, sells agent services, and wrongly says the app uses "public feeds", while Zillow says it uses its MLS agreements]
- **Stale status and price.** Echoed by the forum reply above. [Thin]
- **Frustration like other apps.** SlashGear said Zillow and TripAdvisor "provided results and frustrations similar to those of Booking.com." For Booking.com the writer said ChatGPT "ignored previous instructions, suggested places that were unsuitable, gave incorrect information about property sizes." [SlashGear, Jan 28, 2026] This is one sentence about Zillow, from roughly three conversations, with memory turned off. [Hands-on, Thin]
- **Discovery, not transaction.** [Tested Intelligence, Oct 5, 2026; ChatGPTAppsRank, Jun 10, 2026]
- **Trust and industry anger.** MLSs and brokers questioned whether the app broke IDX rules. NAR told MLSs to check compliance themselves. [Real Estate News, Oct 22, 2025] This doesn't affect UX but explains why Realtor.com's app shows less.
- **Related benchmark note.** The 2024 on-site "natural language" Zillow search also failed basics. For "Bainbridge Island properties with two stories", one of five results was a vacant lot, and "White kitchen homes" returned three homes with no white kitchens. [WAV Group, Sep 6, 2024] That was the Zillow site, not the ChatGPT app, and it is dated, but it shows what happens when the data doesn't contain the attribute.

### 3.2 Redfin (live Feb 6, 2026)

- **What it says it does:** surface listings from an initial query, then "refine their search as they go without re-entering criteria." Examples: "Can you show me homes within 10 miles of a hospital?" and "What about fenced in backyards with a pool?" It shows homes updated from the MLS, with photos, maps, pricing and key details. [Redfin, Feb 6 and 9, 2026; HousingWire, Feb 6, 2026] [Company]
- **First-response shape:** not documented by any hands-on source I found. ChatGPTAppsRank says "Listing cards render inline, and follow-up questions widen into neighborhood and market context rather than restarting the search," but the page itself says it is **doc-verified, not hands-on tested**, so I would not rely on it. [chatgptappsrank.com/apps/redfin, Aug 24, 2026] [Second-hand]
- **Handoff:** "scheduling a tour, connecting with a Redfin agent or getting help with financing — handled seamlessly through Redfin." [Redfin, Feb 6, 2026] TurboHome's comparison says tours go "through Redfin". [TurboHome, Nov 25, 2026] [Vendor]
- **Praise and complaints:** none from independent hands-on users that I could find. Do not borrow Redfin's own conversational search reviews, because that is a different product on Redfin.com.
- **Evidence is thin.** Treat anything about Redfin's in-chat layout as an open question until tested.

### 3.3 Realtor.com (live Mar 30, 2026; deliberately narrow)

- **Pitch:** "pre-search." Interactive affordability calculator in ChatGPT, neighborhood comparison by commute, lifestyle amenities and school boundaries, then a hop to Realtor.com. [Realtor.com blog by Mickey Neuberger and PR Newswire, Mar 30, 2026] [Company]
- **Listing display is deliberately thin:** "a limited preview: a small set of images, price and key facts with clear MLS attribution," with a "strict prohibition on using MLS data to train AI models." [HousingWire, Mar 30, 2026] The blog says the app "transfers your criteria directly into the Realtor.com experience." [Realtor.com blog, Mar 30, 2026]
- **Examples it advertises:** "I'm looking for a neighborhood in Austin with a great park for my kids." "Compare neighborhoods in Los Angeles for a young family who needs a backyard and a sense of community." [Realtor.com blog, Mar 30, 2026]
- **Hands-on reviews:** none found. ChatGPTAppsRank gives it **69/100**, doc-verified only, and says the in-chat experience "ends earlier than Zillow's or Redfin's." [chatgptappsrank.com/apps/realtor-com, Aug 24, 2026] [Second-hand]
- **Evidence is thin.** Only company statements describe the first response.

### 3.4 Apartments.com (live early Aug 2026; rentals only; brief)

- Type `@Apartments.com`; it returns "unit-level availability, current pricing, floor plans, required and recurring fees, professional photography, community videos and immersive Matterport 3D Tours." Users can "compare communities, message a property manager and request or book a tour without leaving ChatGPT." It also offers "a curated shortlist of units that match the renter's specific needs." [Business Wire, Sep 8, 2026] [Company]
- **Claimed result:** referral traffic from ChatGPT up nearly 40% since launch, per internal data. [Business Wire, Sep 8, 2026] [Company, unaudited]
- No independent review found.

### 3.5 TurboHome (live Nov 25, 2026; brief)

- A licensed brokerage in California and Texas. In chat you can book a tour, get disclosures, see comps, request a valuation and draft an offer that a licensed TurboHome agent submits. It also answers price-fairness questions, for example a $1,995,000 San Francisco listing against a $1,959,000 estimate with a $1.86M to $2.06M range. [TurboHome, Nov 25, 2026] [Vendor-authored]
- Their comparison table (which "not described" cells only reflect what company pages say) claims it's the only app that finds and **acts**. Treat the comparison as marketing. [TurboHome, "Real Estate Apps in ChatGPT, Compared", Nov 25, 2026]
- No independent reviews found.

---

## 4. Summary comparison

| | Zillow | Redfin | Realtor.com | Apartments.com | TurboHome |
|---|---|---|---|---|---|
| First response | Map with pins plus cards, applied filters shown (well sourced) | Listings with photos and map (company claim; layout unverified) | Budget or area help first, then a preview of a few images, price and key facts | Shortlist of units with fees, media, 3D tour (company claim) | Listings plus value, affordability, tour actions (vendor claim) |
| Soft-criteria handling | ChatGPT adds caveats in prose. Unverified features are the user's job | Claims hospital distance and fenced yard questions work. Untested | Neighborhood fit by commute, amenities, schools | Pets, amenities, fees | n/a |
| Edit filters by click | No. Chat only | Unknown | Unknown | Unknown | Unknown |
| Handoff | Zillow tour or agent form | Redfin agent, tour, financing | Realtor.com site with your criteria | In chat (message, tour) | In chat, to TurboHome's own agent |
| Independent hands-on evidence | Some | None found | None found | None found | None found |

---

## 5. What the benchmark says (and does not say)

### 5.1 The March 2026 test

Source: Edmund Keith, *The State of AI in Real Estate Search*, Online Marketplaces, report published Mar 2026, tests run Jan–Feb 2026.
URL: https://proptechnews.ch/wp-content/uploads/2026/03/State_of_AI_Real_Estate_Search_PDF.01.pdf

- **Scope:** 22 search interfaces in four groups: established portals, challenger portals, non-portal PropTech and two large language models. Each parameter was scored from +2 (accurate) to −2 (hallucination or misunderstanding). [PDF p.16]
- **Headline:** average accuracy **34%**. Only 8 of 22 got more than half the parameters right. [PDF p.8]
- **Most common failure:** "ignored parameters, where systems silently dropped parts of a query when the underlying data did not exist." Example: for "2 bedroom houses with high ceilings" they "simply ignored the 'high ceilings' parameter and showed results just for two-bedroom houses." [PDF pp.8, 19]
- **Data beats interface:** interfaces did over 4x better on objective than subjective parameters and over 3x better when the data existed in structured form. Kelify went from 23.5% to 52.9% after indexing listing photos, with no interface change. [PDF pp.8, 23]
- **UX critique:** many implementations are "very wordy" and don't show "why match" or confidence, forcing users to verify manually. [PDF p.22] The author felt like a "true power user" for the first two minutes. [PDF p.29] An expert interviewed in the report called ChatGPT apps "a detour, not a solution" compared with native on-site AI. [PDF p.22]
- **LLMs alone:** standalone ChatGPT scored 6% and Gemini 0%. [PDF p.17]

**Important correction for anyone citing this about Zillow or Redfin.** The accuracy table (PDF p.17) lists "Zillow" at 53% and "Redfin" at 59%, both under the category "Traditional portal." **Only one row is labeled as a ChatGPT app: Realestate.com.au (ChatGPT) at 40%, with 40% "no result" answers, versus 17.6% for its own portal AI.** [PDF p.28] The report text also does not say the US portals' ChatGPT apps were scored. My read is that the Zillow and Redfin rows are the portals' own on-site AI, and that no US ChatGPT app has a published score. This is an inference from the table labels, and I could not confirm it in the text. Don't tell a hiring manager "Zillow's ChatGPT app scored 53%."

### 5.2 Other tests

- The W Group's 75% listing-coverage test (3.1), one parish, self-interested, Oct 2025.
- ChatGPTAppsRank editorial scores (Zillow 76, Redfin 75, Realtor.com 69). Zillow's is from one test prompt. The other two are doc-based. [chatgptappsrank.com, Jun 10 and Aug 24, 2026] These are not user ratings.

---

## 6. Thin or conflicting evidence to keep in mind

- **No Reddit or X first-person reviews.** I found Reddit threads about the Zillow launch (r/RealEstateTechnology, Oct 2025, an original post asking "Anyone used this new chatGPT app?") and an r/ChatGPT thread (Feb 24, 2026) where one commenter said it "can work well IF you use the dedicated Zillow tool on ChatGPT with thinking mode." I could not read the comment threads. [Reddit, Oct 2025 and Feb 24, 2026] [Thin] A scrape of X turned up nothing beyond the W Group promotion tweet (Oct 7, 2025).
- **"Tours happen on Zillow" versus the podcast anecdote.** One guest says he booked a tour from a green button in the app. Zillow's own text says tours flow through Zillow. These can both be true if the button is a handoff. Test it.
- **Review sites with an incentive.** Tested Intelligence is a "research-based review." ChatGPTAppsRank's Redfin and Realtor.com pages are doc-only. TurboHome and Apartments.com write about their own apps. Pinova (Jul 2, 2026) says Zillow's share of agent-discovery traffic fell from 41.2% to 33.8% per a report from an AI SEO vendor that sells to agents. I left that out of the findings because it is the wrong kind of evidence for UX.
- **Traffic is small.** Zumper's CEO called ChatGPT-app traffic "single digit percentages." [PDF p.29, Mar 2026]
- **The 2023 plugin era** (Zillow, Redfin, Zumper plugins) is a different product. I did not use it.

---

## 7. Test this before building (30 minutes, free)

Run the same five prompts in Zillow, Redfin and Realtor.com, and screenshot each. Score each answer on: criteria applied, criteria dropped, and whether the app said so.

1. "Zillow/Redfin/Realtor.com, 3-bed under $700k in Austin with a yard, a short commute to the Domain, and not in a flood zone."
2. The same prompt with no app name, to see which app ChatGPT picks (if any).
3. A follow-up that adds a criterion: "only ones that allow dogs." Does it re-query, filter the existing set, or ignore it?
4. A follow-up that removes one: "forget the yard." Does it restore homes it had dropped?
5. A soft criterion: "lots of natural light and quiet street."

Also check: whether a listing card opens fullscreen, whether there is a "save" or "compare" affordance, where the tour button leads, and what happens on a phone.

---

## 8. What to copy

1. **Open with a map and a card row, not a paragraph.** Put price pins on the map and a horizontally scrolling card row below, with price, beds, baths, sqft and status on each card. This is what Zillow shows. [PDF p.28; Real Estate News, Oct 22, 2025]
2. **Show the applied filters as a visible chip row**, as Zillow does, so users can see what the app understood. [Bullseye, Nov 16, 2025]
3. **Go fullscreen on selection.** Inline map first, fullscreen when the user opens a home or asks to compare. Keep the card list in a left rail, which is the pattern users found workable. [Simon Willison, Oct 6, 2025; YouTube tutorial]
4. **Keep the map and the chat in sync.** Zillow's DevDay demo had the map update when the user said "filter to three-bedroom homes with a yard," and "how close is this to a dog park?" came back as chat text. Expose the selected home to the model so it can answer. [Simon Willison, Oct 6, 2025]
5. **Let the model see the loaded data.** Zillow's widget loaded up to about 100 listings with lat/long, lot size and status, which is why follow-ups feel contextual. Return rich structured data to the model as well as to the widget. [Real Estate News, Oct 22, 2025] Mind your data license first. Note that this same trait triggered the MLS compliance dispute.
6. **Say what you can't filter, in plain words.** ChatGPT's "Zillow search doesn't let me directly filter listings by 'low flood risk'…" is the best moment in the evidence. [PDF p.28] Turn it into a first-class, structured "criteria receipt."
7. **Ship example prompts and a one-line cold start.** Realtor.com's blog and Zillow's release both lead with copyable prompts. [Realtor.com, Mar 30, 2026; Zillow, Oct 6, 2025]
8. **Work without an account.** Zillow needs no Zillow login. [Bullseye, Nov 16, 2025] Redfin and Realtor.com are described as needing none, but only by doc-based pages. [ChatGPTAppsRank, Aug 24, 2026] Reviewers list it as a plus.
9. **Keep a pre-search step.** Realtor.com's affordability and neighborhood-fit questions come before listings. Map "what can I afford?" to a monthly-cost answer.
10. **Offer a one-click handoff that lands on the right place.** Zillow's link opens the listing with the tour form ready. [Zillow, Oct 6, 2025] Link to the original listing, not a search page.
11. **Name the data source and keep attribution on cards.** Zillow's cards carry "Listing provided by NWMLS." [PDF p.28]
12. **Compare listings in a table.** ChatGPTAppsRank's one prompt for Zillow ended with a clean comparison table, and that is the part it praised. [chatgptappsrank.com, Jun 10, 2026]

## 9. What to beat

1. **Never drop a criterion silently.** This is the biggest gap in the research. Return a per-search receipt with three states for each ask: applied, approximated (and how), could not check. [PDF pp.8, 19]
2. **Explain "why this matched."** The benchmark author's main UX complaint was no "why match" or confidence and too much text. Put one line per criterion on each card, with the data source behind it. [PDF p.22]
3. **Make the filter chips editable by click.** Zillow shows filters but makes you type changes. [Bullseye, Nov 16, 2025] Let users tap a chip to remove it, and tell the model.
4. **Prevent zero-result dead ends.** One demo went from results to "No homes matching your filters were found" after one more constraint. [YouTube, Oct 12, 2025, Thin] Offer "relax this one" suggestions, ranked by which criterion removed the most homes.
5. **Cover sale and rent without making the user choose.** Zillow makes users say which and defaults to sale. [Zillow, Oct 9, 2025] Search both and label each card.
6. **Cover what the portals leave out.** None of the sources describes a commute to two places, flood or climate risk, or total monthly cost. Zillow's own tool list has commute and monthly cost, but the Seattle screenshot shows flood risk is not a filter. [Bullseye; PDF p.28] Build those and say so on each card. (Verify with your own test in section 7 first.)
7. **Be honest about freshness.** Add "last updated" on each card. Users and an agent test both raise stale prices and missing listings. [W Group, Oct 8, 2025; REtipster, Nov 21, 2026]
8. **Keep text short.** "Very wordy" was the benchmark's criticism. [PDF p.22] Use cards, chips and one-line explanations.
9. **Don't funnel everyone to one portal.** All four incumbents end at their own site, and agents complain about how leads are routed. [Zillow, Oct 6, 2025; Saige, Aug 2026] A neutral app can offer the original listing link plus a plain next step.
10. **Handle thin data gracefully.** The report found data depth drives accuracy: Kelify's score doubled once photos were indexed. [PDF p.23] Where you have no photos or pet policy, say so and ask the user whether to keep the criterion as a "verify later" note on the home.
11. **Avoid the Realtor.com problem for the take-home.** A preview-only app that mostly sends users away is the weakest in-chat experience. [chatgptappsrank.com, Aug 24, 2026, doc-based] Make the entire demo loop complete inside ChatGPT: search, refine, compare, shortlist.
12. **Be explicit about fair housing.** Zillow built fair-housing instructions and a classifier, and does not allow demographic filters. [Zillow, Oct 6, 2025; Bullseye] Do the same, and don't claim neighborhood "vibe" you can't source.

---

## 10. Source list (URL, date)

| Source | Date | URL |
|---|---|---|
| Zillow: "Zillow becomes the only real estate app in ChatGPT" | Oct 6, 2025 | https://www.zillow.com/news/zillow-becomes-first-real-estate-app-in-chatgpt/ |
| Zillow press release | Oct 6, 2025 | https://zillow.mediaroom.com/2025-10-06-Zillow-debuts-the-only-real-estate-app-in-ChatGPT |
| Zillow FAQ: "How Zillow's App in ChatGPT expands listing reach…" | Oct 9, 2025 | https://www.zillow.com/news/how-zillows-app-in-chatgpt-expands-listing-reach-and-protects-industry-rules/ |
| Zillow: "ChatGPT, Gemini and Claude all connect to Zillow" | Oct 21, 2026 | https://www.zillow.com/news/when-people-ask-ai-about-housing-chatgpt-gemini-and-claude-all-connect-to-zillow/ |
| Bullseye: "ChatGPT App Walkthrough: Zillow" (excerpt via search; fetch gave 503) | Nov 16, 2025 | https://www.trybullseye.ai/blog/chatgpt-app-review-zillow |
| Real Estate News: "Zillow's ChatGPT integration forces industry reckoning" | Oct 22, 2025 | https://www.realestatenews.com/2025/10/22/zillows-chatgpt-integration-forces-industry-reckoning |
| Simon Willison: OpenAI DevDay 2025 live blog | Oct 6, 2025 | https://simonwillison.net/2025/Oct/6/openai-devday-live-blog/ |
| Online Marketplaces: *State of AI in Real Estate Search* (PDF) | Mar 2026 | https://proptechnews.ch/wp-content/uploads/2026/03/State_of_AI_Real_Estate_Search_PDF.01.pdf |
| Online Marketplaces: "5 Reasons ChatGPT Isn't Going to Take Over Real Estate Search" | Jan 15, 2026 | https://www.onlinemarketplaces.com/articles/5-reasons-chatgpt-isnt-going-to-take-over-real-estate-search-unless/ |
| Tested Intelligence: Zillow app review | Oct 5, 2026 | https://testedintelligence.com/zillow-chatgpt-app/ |
| ChatGPTAppsRank: Zillow (76/100, tested Jun 10, 2026) | Jun 10, 2026 | https://chatgptappsrank.com/apps/zillow |
| ChatGPTAppsRank: Redfin (75/100, doc-verified) | Aug 24, 2026 | https://chatgptappsrank.com/apps/redfin |
| ChatGPTAppsRank: Realtor.com (69/100, doc-verified) | Aug 24, 2026 | https://chatgptappsrank.com/apps/realtor-com |
| SlashGear: "5 Apps You Might Not Want To Use With ChatGPT Right Now" | Jan 28, 2026 | https://www.slashgear.com/2086133/chatgpt-apps-should-not-use-right-now/ |
| The W Group: "Zillow's ChatGPT App Missed 25% of Active Listings" | Oct 8, 2025 | https://www.thewgrouprealestate.com/blog/zillows-chatgpt-app-vs-mls-why-working-with-a-local-w-group-agent-wins/ |
| DataCamp: "How to Use ChatGPT Apps" | Oct 15, 2025 | https://www.datacamp.com/tutorial/chatgpt-apps-guide |
| YouTube: "Get the Most Out of the Zillow App in ChatGPT!" (transcript excerpt) | undated in excerpt | https://www.youtube.com/watch?v=avBBsfO9KtE |
| YouTube: "ChatGPT's App Store Moment Has Arrived" (transcript excerpt) | Oct 12, 2025 | https://www.youtube.com/watch?v=HgXdOeSfsfk |
| Podcast transcript with Zillow's engineering chief (Exa) | Sep 19, 2026 | https://exa.ai/library/podcast/btkr1bg0y0m/episode/1w2wd2076ns |
| REtipster Forum thread | Oct 19, 2026 (reply Nov 21, 2026) | https://forum.retipster.com/t/zillows-connector-plugin-in-claude-and-chatgpt/11386 |
| ActiveRain: "Zillow Is Now Inside ChatGPT and Claude" | Oct 21, 2026 | https://activerain.com/blogsview/5953896/zillow-is-now-inside-chatgpt-and-claude--what-it-means-for-agents |
| Saige: "Zillow ChatGPT App: What It Means for Agents" | Aug 10, 2026 (upd. Aug 30) | https://www.realsaige.com/plot/zillow-app-in-chatgpt-real-estate-agents |
| WAV Group: "Zillow's AI stumble" (on-site search, not the app) | Sep 6, 2024 | https://www.wavgroup.com/2024/09/06/real-ai-zillow-ai-stumbles/ |
| Reddit r/RealEstateTechnology (original post only) | Oct 2025 | https://www.reddit.com/r/RealEstateTechnology/comments/1o5hihr/chatgpt_and_zillow_will_ai_eat_portals/ |
| Reddit r/ChatGPT | Feb 24, 2026 | https://www.reddit.com/r/ChatGPT/comments/1rczuby/can_ai_actually_pull_property_data_better_than/ |
| Redfin press release | Feb 6, 2026 | https://www.redfin.com/news/press-releases/redfin-debuts-real-estate-app-in-chatgpt/ |
| Redfin news post (updated Feb 9, 2026) | Feb 6, 2026 | https://www.redfin.com/news/redfin-debuts-its-home-search-app-in-chatgpt/ |
| HousingWire: Redfin | Feb 6, 2026 | https://www.housingwire.com/articles/redfin-chatgpt-home-search/ |
| Realtor.com / PR Newswire | Mar 30, 2026 | https://www.prnewswire.com/news-releases/search-homes-and-see-what-you-can-afford-with-the-new-realtorcom-app-in-chatgpt-302727498.html |
| Realtor.com blog: "Navigating the Pre-Search Phase" | Mar 30, 2026 | https://www.realtor.com/homemade/realtor-com-app-in-chatgpt/ |
| HousingWire: Realtor.com | Mar 30, 2026 | https://www.housingwire.com/articles/realtorcom-chatgpt-app-launch/ |
| Apartments.com / Business Wire | Sep 8, 2026 | https://www.businesswire.com/news/home/20260908894193/en/OpenAI-Features-Apartments.com-in-GPT-6-Astra-Apartment-Hunting-Demo |
| TurboHome launch post | Nov 25, 2026 | https://www.turbohome.com/blog/turbohome-real-estate-app-in-chatgpt |
| TurboHome comparison (vendor) | Nov 25, 2026 | https://www.turbohome.com/blog/real-estate-apps-in-chatgpt-compared |
| Pinova blog (lead-gen vendor; used only for context) | Jul 2, 2026 | https://www.pinova.in/blog/real-estate-portals-chatgpt-app-2026 |
