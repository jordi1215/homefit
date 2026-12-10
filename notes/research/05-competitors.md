# Competitors: what they do well and badly

**Bottom line:**
- **Correct ANALYSIS.md: Zillow is no longer the only real estate app in ChatGPT.** Redfin (Feb 6, 2026), Realtor.com (Mar 30, 2026) and Apartments.com (Aug 2026) all have apps there. Zillow has also had a Claude connector since Oct 19, 2026. **[sourced]** (links below)
- **Every portal app works as a funnel.** Each one shows listing previews and then hands off to its own site for tours, agents or mortgages (Zillow Premier Agent, Redfin plus Rocket Mortgage, Realtor.com agents). None ranks purely by fit, and none is neutral about agents. **[sourced]** for the handoffs, **[inference]** for the incentive.
- **Flood and climate risk is the clearest open gap.** Zillow removed First Street climate scores from listings in Dec 2025 after MLS pushback. None of the ChatGPT apps is documented as filtering on risk. **[sourced]**
- **Nobody documents explained matches, a "watch out" line, or stale-listing honesty inside chat.** Those, plus total monthly cost and side-by-side comparison in a widget, are where homefit can visibly win. **[inference]**
- **Consumer trust in AI home search is low.** Cotality found only 16% of prospective buyers trust AI to help find a home. Showing sources, applied filters and freshness is the product, not decoration. **[sourced]**

> **Method note:** WebFetch and curl could not reach any outside host in this session. Every **[sourced]** claim below therefore rests on **search-result snippets** of the linked page, not a full read. Treat exact wording and numbers as snippet-level.

## Questions this answers
1. Exactly what Zillow's ChatGPT app does, and how it has changed in 2026.
2. Which other portals have shipped ChatGPT or Claude apps since Oct 2025, and what each does.
3. What the portals' on-site AI search (Zillow AI mode, Redfin conversational search, Homes AI, Apartments.com Ai) does.
4. Which AI-native startups and general assistants (Google, Perplexity, Copilot) are real competitors.
5. Where homefit can credibly beat all of them in a 1.5-day build, and what to say when asked "what did you do better than Zillow in ChatGPT?"

## Findings

### 1. Zillow in ChatGPT (launched Oct 6, 2025)

**How it works**
- It launched on OpenAI DevDay on Oct 6, 2025. It is live for logged-in US ChatGPT users on Free, Plus and Pro plans. **[sourced]** ([Zillow newsroom](https://www.zillow.com/news/zillow-becomes-first-real-estate-app-in-chatgpt/), search snippet; [RISMedia](https://www.rismedia.com/2025/10/06/zillow-debuts-real-estate-app-chatgpt/))
- You invoke it by starting a prompt with "Zillow". It returns listings with photos, a map and prices. Tours, agents and financing hand off to Zillow. **[sourced]** (same)
- For sale versus rent, it defaults to for-sale unless the user says "for rent". Area-detail carousels can show both. **[sourced]** ([Zillow newsroom via reallyo/guide snippets](https://www.reallyo.com/blog/zillow-in-chatgpt-claude-gemini))
- What a hands-on test saw:
  - Real Estate News asked for "for-sale listings in Orlando… $0–$400K" and got a map with red price pins. **[sourced]** ([Real Estate News](https://www.realestatenews.com/2025/10/22/zillows-chatgpt-integration-forces-industry-reckoning))
  - The app's own answer said it pulls "up to ~100 listings… from the first page of results". That points to a single page of results, not an exhaustive search. **[sourced]** (same, snippet)
- Third-party write-ups disagree on its filters:
  - One says price and beds/baths are filters, and refinement is typed in chat ("tighten price to $475k", "only condos", "sort by newest"). **[sourced]** ([Skyline School](https://www.skylineschool.net/post/zillow-in-chatgpt-guide-for-north-carolina-real-estate-agents), snippet)
  - Bullseye claims commute time and monthly cost too. **[sourced]** ([Bullseye walkthrough](https://www.trybullseye.ai/blog/chatgpt-app-review-zillow/), snippet). Neither claim is confirmed by Zillow.
  - **[inference]** Trust Zillow's own wording: built-in filters are location plus sale/rent. Everything else depends on ChatGPT translating it.
- It reads text facts and public remarks only. It does not see photos, 3D tours, or agent-only remarks or disclosures. **[sourced]** ([Ylopo](https://www.ylopo.com/blog/zillow-and-chatgpt-integration), marketing blog, snippet)
- No published teardown of its MCP tool names exists. Third-party "Zillow MCP" servers on GitHub and Apify are unofficial scrapers, not Zillow's. **[sourced]** ([ChatForest](https://chatforest.com/reviews/real-estate-property-mcp-servers/), snippet)

**Data, compliance and fair housing**
- Zillow says the app runs inside its existing IDX agreements. OpenAI gets no MLS data, and the data is not used for training. Zillow compares it to "running the Zillow app on an iPhone". **[sourced]** ([Inman interview with Josh Weisberg, SVP AI](https://www.inman.com/2025/10/16/inside-zillows-bold-chatgpt-integration-and-what-it-means/))
- The industry backlash was about data, not UX:
  - WAV Group's Lund called it a "slick experience" that masks a "serious problem" with IDX rules. **[sourced]** ([WAV Group](https://www.wavgroup.com/2025/10/14/the-zillow-chatgpt-integration-of-idx-data-a-test-of-opinion/); [OnlineMarketplaces](https://www.onlinemarketplaces.com/articles/zillow-criticised-for-openai-integration/))
  - NAR deferred to individual MLSs. **[sourced]** ([RISMedia](https://www.rismedia.com/2025/10/21/nar-defers-zillow-chatgpt-mlss-assess-enforce/))
  - Canopy MLS said the app "remains compliant… at this time". **[sourced]** (Inman, above)

**UX criticism**
- Gene Munster's team tested 10 ChatGPT apps and found only 2 more useful than the native product. Zillow returned accurate results for "2+ bed house in South Minneapolis". The verdict was that it turns a "very visual, filter-heavy product into chat" and is less useful than zillow.com. **[sourced]** ([genemunster.com](https://genemunster.com/apps-in-chatgpt-still-early-and-the-foundation-for-app-based-agentic-ai/), snippet; the snippet says it scored 0/5)
- An agent blog asks whether it is "innovation or just hype". It argues the AI inherits the Zestimate's data blind spots. **[sourced]** ([Hank Bailey](https://www.hankbailey.com/blog/2025/10/28/ai-meets-real-estate-zillows-chatgpt-integration-innovation-or-just-hype/), snippet)
- Platform-level drag:
  - A Mar 30, 2026 Bloomberg report, as summarized secondhand, said technical limits reduced many ChatGPT apps to "little more than prompt templates", with low traffic, poor discovery and almost no performance data for developers. **[sourced]** ([MegaOne analysis](https://megaoneai.com/analysis/openai-s-chatgpt-app-store-took-aim-at-apple-but-results-lag-so-far/), secondary, snippet)
- **[inference]** Those complaints point straight at homefit's opportunity: an app that is more than a prompt template, with criteria ChatGPT cannot do alone.

**2026 updates and metrics**
- Planned features: new-construction listings and 3D tours "over time". I found no confirmed ship date. **[sourced]** ([HousingWire](https://www.housingwire.com/articles/zillow-chatgpt-launch-app-integration/), snippet)
- Zillow disclosed no ChatGPT-specific usage numbers in its Q1 or Q3 2026 calls. **[sourced]** ([Fool Q3 2026 transcript](https://www.fool.com/earnings/call-transcripts/2026/11/05/zillow-zg-q3-2026-earnings-call-transcript/), [GuruFocus Q3 highlights](https://www.gurufocus.com/news/9173941/zillow-group-inc-z-q3-2026-earnings-call-highlights-revenue-grows-7-to-724-million-as-rentals-surge-and-preferred-transition-accelerates), snippets)
- What the Q3 2026 call did say:
  - Management sees "not really… any impact yet from AI search or agentic platforms".
  - About 80% of traffic is direct.
  - Q3 traffic was down 3% YoY, to 215M average monthly uniques. **[sourced]** (same; [HousingWire](https://www.housingwire.com/articles/zillow-traffic-ai-mode-q3/))

**Zillow beyond ChatGPT**
- **Claude connector (Oct 19, 2026):**
  - It covers buy and rent search, home values (Zestimate) and affordability.
  - It uses the same Zillow MCP connection as the ChatGPT app.
  - Zillow sends no data to Anthropic, and MLS attribution appears on the cards. **[sourced]** ([Zillow newsroom](https://www.zillow.com/news/zillow-brings-specialized-housing-intelligence-to-claude-with-a-path-to-tours-agents-and-financing/), [Zillow "all connect" post](https://www.zillow.com/news/when-people-ask-ai-about-housing-chatgpt-gemini-and-claude-all-connect-to-zillow/), [Real Estate News](https://www.realestatenews.com/2026/10/20/zillows-home-search-tools-now-available-in-claude))
  - Sources conflict on whether tours or agent contact happen in Claude. Reallyo cites Zillow's help page: read-only, with tours and agent contact handled on Zillow. **[sourced]** ([reallyo](https://www.reallyo.com/blog/zillow-in-chatgpt-claude-gemini))
  - A commentator notes the "Connect with an agent" button routes buyers into Zillow's own agent network. **[sourced]** ([Leo Robles](https://iamleorobles.substack.com/p/zillow-is-now-inside-claude-heres))
- **Gemini:** a separate integration limited to rentals and rental tour booking. **[sourced]** (Zillow "all connect" post)
- **On-site natural-language search:**
  - Launched Jan 26, 2023, iOS first.
  - Expanded Sept 2024 to commute time, affordability, schools and nearby points of interest.
  - Natural-language searches can be saved with alerts. **[sourced]** ([Zillow press release 2023](https://zillow.mediaroom.com/2023-01-26-Zillows-new-AI-powered-natural-language-search-is-a-first-in-real-estate), [2024](https://zillow.mediaroom.com/2024-09-04-Zillows-AI-powered-home-search-gets-smarter-with-new-natural-language-features))
  - **[inference]** Zillow can already parse commute and schools on its own site, but its ChatGPT app does not document them as filters. The asymmetry looks deliberate: the best features stay on Zillow.
- **AI mode ("Ask Zillow", Mar 25, 2026):**
  - It is conversational, remembers preferences across sessions, books tours and connects agents.
  - It explains BuyAbility, Zestimates and price cuts. **[sourced]** ([Inman](https://www.inman.com/2026/03/25/zillow-goes-ai-mode-with-new-home-search-assistant/), [Real Estate News](https://www.realestatenews.com/2026/03/26/how-will-zillows-latest-ai-feature-impact-agents))
  - Users mostly ask about affordability, neighborhoods and comparing homes by feature. **[sourced]** (same)
  - It reached 100% of signed-in users by Q3 2026. From March to September, 2.5M+ people asked 8.5M questions. **[sourced]** (Q3 2026 call snippets above)
  - **[inference]** Those question types are exactly what the ChatGPT app is thin on. They confirm the demand homefit should serve.
- **Climate risk removed:** Zillow dropped First Street climate scores from 1M+ listings in late Nov 2025 after CRMLS objected, leaving only a link out. Redfin, Realtor.com and Homes.com still show them. **[sourced]** ([TechCrunch](https://techcrunch.com/2025/12/01/zillow-drops-climate-risk-scores-after-agents-complained-of-lost-sales), [The Real Deal](https://therealdeal.com/national/2025/12/01/zillow-drops-climate-risk-scores-after-industry-pushback))
- **Stale listings, a long-running complaint:**
  - A 2012 study claimed 35%+ of Zillow and Trulia "for sale" homes were already sold or pulled. Zillow has said a lead on a stale listing "is still a good lead". **[sourced]** ([Bottom Line](https://bottomlineinc.com/?p=15544), [Seattle Bubble 2013](https://seattlebubble.com/blog/2013/09/16/zillow-trulia-still-apathetic-about-data-quality), old)
  - CBS Colorado covered accuracy complaints. **[sourced]** ([CBS](https://www.cbsnews.com/colorado/news/home-sellers-finding-problems-with-accuracy-on-zillow), undated snippet)
  - **[inference]** The data is old, but the incentive it describes (stale listings still generate leads) is exactly HiringCafe's ghost-jobs argument.

### 2. Redfin (owned by Rocket since July 1, 2025)
- **Ask Redfin** (beta Mar 2024, nationwide around May 2024):
  - Per-listing Q&A in the iOS app. 59% of questions are about the property being viewed.
  - It escalates to a Redfin agent and runs under fair-housing instructions. **[sourced]** ([Redfin](https://www.redfin.com/news/introducing-ask-redfin/), [Inman](https://inman.com/2024/05/03/redfin-ai-search-assistant-ask-redfin-launches-nationwide))
- **Conversational search** (Nov 13, 2025, web; iOS in Dec):
  - Users refine by commenting on suggested listings and answer follow-ups about commute time or closeness to a school.
  - Early testers viewed about 2x as many listings. **[sourced]** ([Business Wire](https://www.businesswire.com/news/home/20251113066597/en/Redfin-Debuts-Conversational-Search-to-Reinvent-How-People-Find-Homes))
  - One secondary source says these users were 47% more likely to request tours. **[sourced]** ([Pinova](https://www.pinova.in/blog/real-estate-portals-chatgpt-app-2026), vendor blog)
- **Redfin app in ChatGPT** (Feb 6, 2026):
  - Search on a budget and city, then ask follow-ups about neighborhoods, commute times, school districts and price trends without re-entering criteria.
  - Found under Settings > Apps > Explore. **[sourced]** ([Redfin press release](https://www.redfin.com/news/press-releases/redfin-debuts-real-estate-app-in-chatgpt/), [Investing.com](https://www.investing.com/news/company-news/redfin-launches-new-chatgpt-app-for-conversational-home-search-93CH-4490465), [RISMedia](https://www.rismedia.com/2026/02/09/redfin-extends-ai-powered-home-search-into-chatgpt/))
  - I found no independent hands-on review. **[sourced]** (absence across searches)
- **Rocket implications:**
  - Rocket Homes search was shut down and folded into Redfin.
  - Every listing has prequal buttons.
  - "Rocket Preferred Pricing" gives a 1-point rate cut or up to $6,000 if the buyer uses both a Redfin agent and Rocket. **[sourced]** ([HousingWire](https://www.housingwire.com/articles/rocket-completes-redfin-deal-announces-rocket-preferred-pricing/), [HousingWire](https://www.housingwire.com/articles/rocket-revamps-real-estate-arm-moves-home-search-to-redfin/))
  - **[inference]** Redfin's chat is a mortgage-and-brokerage funnel. Its "monthly cost" answers will steer toward Rocket. A neutral cost breakdown is a differentiator.

### 3. Realtor.com, Homes.com, Apartments.com, Trulia
- **Realtor.com app in ChatGPT** (Mar 30, 2026):
  - Built for "pre-search": an affordability calculator, neighborhood comparison and rent-vs-buy.
  - Listings are limited previews (images, price, key facts, MLS attribution), with full listings and agents on Realtor.com. **[sourced]** ([PR Newswire](https://www.prnewswire.com/news-releases/search-homes-and-see-what-you-can-afford-with-the-new-realtorcom-app-in-chatgpt-302727498.html), [Real Estate News](https://www.realestatenews.com/2026/03/30/realtor-com-the-latest-portal-to-launch-search-app-in-chatgpt), [HousingWire](https://www.housingwire.com/articles/realtorcom-chatgpt-app-launch/))
  - Pulse's critique: the limited previews may frustrate power users. **[sourced]** ([Pulse](https://www.pulse.bot/proptech/news/realtorcom-deploys-chatgpt-homesearch-app-aiming-to-capture-presearch-shoppers-ddc6afc0-ba1f-4097-9e4d-aaa00b21bfcb))
  - Separately, Realtor.com runs RealAssist AI on Gemini. **[sourced]** ([PYMNTS](https://www.pymnts.com/artificial-intelligence-2/2026/the-ai-house-hunter-meets-a-skeptical-market/), paywalled snippet)
- **Homes.com Homes AI** (CoStar, Feb 17, 2026):
  - Voice or text, "filterless" search built on Microsoft Azure OpenAI.
  - Data stays in CoStar's systems. It is planned for Apartments.com, LoopNet and others.
  - It is not in ChatGPT. **[sourced]** ([CoStar release](https://www.costargroup.com/press-room/2026/costar-group-launches-transformative-ai-experience-homescom-redefining-future-home), [Inman](https://www.inman.com/2026/02/17/homes-com-moves-toward-filterless-search-with-ai-assistant/))
  - I did not verify the "your listing, your lead" model or user reviews of Homes AI; my search budget ran out.
- **Apartments.com:**
  - "Apartments.com Ai" conversational rental search launched Jun 16, 2026. **[sourced]** ([Morningstar/BW](https://www.morningstar.com/news/business-wire/20260616473542/costar-group-launches-apartmentscom-ai-redefining-the-future-of-apartment-search))
  - The ChatGPT app launched in early Aug 2026. Invoke it with @Apartments.com. It shows unit-level availability, pricing and fees, and lets you message or book a tour inside ChatGPT.
  - CoStar claims about 40% more referral traffic from ChatGPT since launch, per a Sept 8, 2026 release. **[sourced]** ([Apartments.com](https://www.apartments.com/grow/learning-center/chatgpt-app), [directory listing](https://chatgpt.com/plugins/plugin_asdk_app_6a6a8fe3c4948191b45865bfa0b64626), [costargroup PDF](https://costargroup.gcs-web.com/node/17306/pdf))
  - **[inference]** It is the strongest in-chat app for rentals, because it shows unit-level availability and fees and takes actions in chat. It is the rental bar to match, not Zillow.
- **Trulia** (Zillow-owned): no AI or ChatGPT product found. Not a factor. **[inference]**
- **Other portals abroad:** realestate.com.au (Australia) launched a ChatGPT app in Feb 2026. **[sourced]** ([Real Estate News](https://www.realestatenews.com/2026/03/30/realtor-com-the-latest-portal-to-launch-search-app-in-chatgpt), snippet)
- **Compass, Opendoor, Rocket standalone:** not researched. My search budget ran out before I reached them.

### 4. AI-native startups (verified live)
| Company | What it does | Data | Status |
|---|---|---|---|
| **HouseMe.ai** | "Lifestyle search": describe how you want to live and get matched listings. **[sourced]** ([Inman](https://www.inman.com/2026/08/05/housemeai-lifestyle-search-us-launch/), [HousingWire](https://www.housingwire.com/articles/houseme-ai-us-mls/)) | Direct MLS feeds **[sourced]** | Live and free in DC, MD, VA, DE, PA, NJ, WV since Aug 2026. Started in Toronto, June 2026. **[sourced]** |
| **Homa** | An AI-guided brokerage that covers search, touring, negotiation and closing. The buyer gets up to a 2% credit. **[sourced]** ([Yahoo/BW](https://finance.yahoo.com/real-estate/articles/homa-raises-5-million-redefine-120000123.html), [Fox 26](https://www.fox26houston.com/news/ai-homebuyer-platform-without-realtor)) | MLS through its brokerage license **[inference]** | FL, TX, CA (soft launch). $5M seed, Oct 2026. **[sourced]** |
| **John L. Scott, Inside Real Estate, Northwest MLS** | Broker and MLS sites with natural-language search. **[sourced]** ([RISMedia](https://www.rismedia.com/2026/06/10/john-l-scott-ai-powered-home-search/), [HousingWire](https://www.housingwire.com/articles/inside-real-estate-puts-forth-ai-powered-home-search-platform/), [425 Business](https://www.425business.com/news/northwest-multiple-listing-service-new-ai-technology/article_e2ae9cac-2ae0-4b69-b5c4-f22c07f785ab.html)) | Their own MLS/IDX | Regional |

**[inference]** None of these is in ChatGPT, and none is national with risk and commute data. They show "lifestyle search" is a known pitch. Homefit's edge must be the ChatGPT-native experience and honest data, not natural-language parsing alone.

### 5. General assistants
- **Google:** a sponsored listings test with HouseCanary/ComeHome started Dec 2025 in a few markets and relaunched in 2026 (about 7 markets). It has paid book-a-tour, find-an-agent and ask-a-question buttons that route to buyer agents who pay. Zillow shares fell more than 8% on the news. **[sourced]** ([The Real Deal](https://therealdeal.com/national/2026/05/20/what-googles-home-listings-test-means-for-fractured-mls-scene/), [GeekWire](https://www.geekwire.com/2025/googles-real-estate-listings-experiment-sends-zillow-shares-down-more-than-8/), [Inman](https://www.inman.com/2025/12/15/analyst-portals-like-zillow-face-long-term-risk-from-google-real-estate-experiment/))
  - Zillow said SimilarWeb showed no traffic hit in the pilot markets. **[sourced]** ([Inman Jun 2026](https://www.inman.com/2026/06/16/google-home-search-listings-zillow-response/))
  - I found no evidence that Google AI Mode itself shows listings.
- **Perplexity:** I found no Zillow–Perplexity partnership; the "2024 partnership" premise is **unconfirmed**. WAV Group frames Perplexity's agent as competing on execution, using the example "search daily for properties under $1M with short-term rental licenses". **[sourced]** ([WAV Group](https://www.wavgroup.com/2026/04/02/from-search-to-execution-why-perplexitys-computer-signals-the-next-battle-for-real-estate-ai/))
- **Microsoft Copilot:** no consumer listings feature found. Microsoft's role is as CoStar's AI vendor (Homes AI, Apartments.com Ai). The old Bing real estate search, which used Zillow and Redfin feeds, had stale-status problems. **[sourced]** ([Propmodo](https://propmodo.com/bings-new-ai-zillow-integration-has-some-calling-for-an-investigation/), undated)

### 6. Consumer sentiment
- Cotality: only 16% of prospective US buyers trust AI to help find a home, down from 30%. 44% would pay more for a human to verify AI output. **[sourced]** ([Cotality](https://www.cotality.com/insights/analysis/trust-but-verify-ai), via PYMNTS snippet)
- Bankrate/YouGov: 59% of recent home or mortgage shoppers used AI tools. **[sourced]** ([Bankrate](https://bankrate.com/mortgages/ai-homebuying-survey/), snippet)
- **[inference]** People use AI but don't trust it. Showing applied filters, sources and timestamps answers that distrust directly.

### 7. Feature matrix
Y = documented; P = partial or on-site only; N = documented absent; ? = not documented or unverified. All cells are **[inference]** from the sourced findings above.

| | NL criteria | Explains matches | Commute | Flood/climate | Schools | Total monthly cost | Compare homes | Stale-listing honesty | In ChatGPT | No ads/agent push |
|---|---|---|---|---|---|---|---|---|---|---|
| Zillow in ChatGPT | P (location + sale/rent built in; rest via chat) | ? | ? | N (scores removed) | ? | ? (affordability prompts) | ? | ? | Y | N (Premier Agent, tours) |
| Zillow AI mode (on site) | Y | P | Y (since 2024) | N | Y | Y (BuyAbility) | Y | ? | N (Claude: Y) | N |
| Redfin in ChatGPT | Y | ? | Y | ? (First Street on site) | P (school districts) | P (Buying Power, Rocket) | ? | ? | Y | N (Redfin agent + Rocket) |
| Realtor.com in ChatGPT | P (pre-search) | ? | ? | ? (on site) | ? | Y (calculator) | P (neighborhoods) | ? | Y | N |
| Homes.com Homes AI | Y (voice) | ? | ? | P (First Street on site) | ? | ? | ? | ? | N | ? |
| Apartments.com (ChatGPT + Ai) | Y | ? | ? | ? | ? | P (fees shown) | ? | P (unit-level availability) | Y | N (tours/leasing) |
| HouseMe.ai | Y (lifestyle) | P | ? | ? | ? | ? | ? | ? | N | ? |
| Homa | P | ? | ? | ? | ? | ? | ? | ? | N | N (it is the brokerage) |
| Google listings test | N | N | N | N | N | N | N | ? | N | N (paid agent buttons) |
| **homefit (target)** | **Y + chips** | **Y + "watch out"** | **Y** | **Y (FEMA)** | **Y** | **Y (PITI + HOA, neutral)** | **Y (widget)** | **Y (DOM, last updated, source)** | **Y** | **Y** |

## What this means for homefit
1. **Update the pitch.** Don't claim to be the second real estate app in ChatGPT. Zillow, Redfin, Realtor.com and Apartments.com are all there, and Zillow is in Claude. Position homefit as "the only one that isn't a funnel".
2. **Make flood risk a headline criterion.** Use the FEMA flood zone on every card, as a filter and as a "watch out" line. Zillow publicly retreated from climate data, and no ChatGPT app documents a risk filter. This is the most defensible demo moment.
3. **Show applied criteria as chips, split into hard filters and ranking factors.** Zillow refines invisibly through chat, and the Munster review complained the app reduces a filter-heavy product to chat. Visible, editable criteria fix that.
4. **Give every card a "why it fits" line and a "watch out" line.** No competitor documents explained ranking. This copies HiringCafe's "rank by fit, not ads" value.
5. **Show a neutral total monthly cost** (principal and interest at the current rate, tax, insurance estimate, HOA), with assumptions visible and no lender CTA. This counters the Redfin/Rocket and Zillow BuyAbility funnels.
6. **Build a compare widget for "compare #2 and #4".** Comparing homes is a top AI-mode use, but Zillow keeps that feature on its own site, not in ChatGPT.
7. **Put freshness on every card:** source, last-updated time and days on market, plus a line such as "excluded 14 pending or stale listings". This is HiringCafe's ghost-jobs thesis applied to homes.
8. **Handle commute as a real computation** (one routing call for the shortlist only), not a text guess. Redfin only asks about commute conversationally.
9. **No agent CTA. The outbound link goes to the listing source.** Say this explicitly in the README.
10. **One-line answer to "what did you do better than Zillow in ChatGPT?":** "Zillow's app takes a city and shows you its feed, then sends you to an agent. Homefit takes your whole sentence, including commute, flood risk and true monthly cost, shows you the filters it applied, tells you why each home fits and what to watch out for, and never sells you an agent."

## Open questions and limits
- **No full-page reads.** WebFetch and curl could not reach zillow.com, zillowgroup.com, geekwire.com or any other outside host, so everything is search-snippet level. Re-verify key quotes if the network opens.
- **Search budget exhausted.** These were not covered: Homes.com "your listing, your lead" details and Homes AI user reviews; Compass, Opendoor and Trulia AI; Reddit, X and YouTube user reactions (no Reddit threads surfaced in two tries); Copilot's current consumer features.
- **Zillow ChatGPT filters are disputed.** Zillow says location plus sale/rent. Bullseye claims commute and monthly cost. A 5-minute hands-on test in ChatGPT before the Loom would settle it, and could become a "we tried Zillow with this exact prompt" slide.
- **No ChatGPT-specific usage metrics** from Zillow, Redfin or Realtor.com. Apartments.com's +40% referral figure is CoStar's own.
- **The Bloomberg "prompt templates" report** is known only through a secondary summary.
- **Perplexity–Zillow 2024 partnership:** not found. Treat it as unconfirmed.
