# Monetization

**Bottom line:**
- Every incumbent earns mainly from the agent and lender side, through leads, referral fees, memberships or mortgages. None charges the home searcher. Zillow's For Sale revenue was $489M of $724M in Q3 2026. Zillow Flex agents pay Zillow up to 40% of their side's commission on closed deals. **[sourced]**
- OpenAI's plugin rules shut out the obvious in-chat models. Plugins "must not serve advertisements," may sell only physical goods, and may not show subscription plans or promote upgrades. Anything homefit charges for has to happen off-ChatGPT and stay invisible in the plugin. **[sourced]**
- Paying for referrals on mortgage, title, insurance or brokerage carries RESPA Section 8 and state-licensing risk. That rules out per-lead or per-closing fees for a one-person project without a brokerage license. **[sourced + inference]**
- HiringCafe's model is "free for candidates; employers pay." Hamed's framing is "advertising model, not a true search model." The homes equivalent is: buyers and renters are always free, ranking is never for sale, and the listing side pays for tools. **[sourced + inference]**
- **Recommendation for the README:** free search with no paid placement. Future revenue comes from a flat-fee B2B subscription for listing agents and brokerages. It sells buyer-demand insight and listing-quality tools, never leads or ranking. **[inference]**

## Questions this answers
- How do Zillow, Redfin/Rocket, CoStar (Homes.com, Apartments.com) and Realtor.com make money now?
- How does HiringCafe make money, and what is its stance on ads?
- What do OpenAI's 2026 rules allow for plugin monetization: ads, digital goods, checkout, external links?
- Which models fit homefit, given RESPA, state licensing, HiringCafe's values and OpenAI's rules?
- What one model should the README mention?

## Findings

### 1. How incumbents make money

| Company | Main model | Latest numbers | Tag |
|---|---|---|---|
| **Zillow** | **Residential:** Premier Agent leads ("connections") sold to agents. Flex/Preferred agents pay no upfront fee but owe Zillow a **percentage of their side's commission** on each closed deal. **Rentals:** listings and ads paid by landlords and multifamily operators. **Mortgages:** Zillow Home Loans. **SaaS:** ShowingTime scheduling ("Appointment Center, a SaaS and call center solution"). | Q3 2026: revenue $724M (+7%). Residential $419M (−4%). Rentals $220M (+26%; multifamily +35%; record 81k multifamily properties). Mortgages $70M (+32%; purchase originations $2.0B, +55%). For Sale total $489M, flat. 77% share of category visitors. | **[sourced]** [Q3 2026 8-K exhibit](https://www.sec.gov/Archives/edgar/data/0001617640/000161764026000068/q32026991.htm), [Q3 10-Q](https://www.sec.gov/Archives/edgar/data/0001617640/000161764026000069/z-20260930.htm), [OnlineMarketplaces](https://www.onlinemarketplaces.com/articles/zillow-q3-2026-rentals-revenue-hits-220m-as-residential-slips-to-419m/) (search snippets) |
| Zillow Flex detail | The fee varies by property location and price. Zillow's pricing page lists **40%** for seller connections; third parties cite a 15–40% range. Zillow can change rates on 15 days' notice. Closing documents are due within 4 days. One source says Flex was rebranded "Zillow Preferred" in 2026. | — | **[sourced]** [Flex pricing](https://www.zillow.com/premier-agent/flex-pricing), [Flex FAQ](https://www.zillow.com/z/flex-performance-terms/flex-faq), [The Close](https://theclose.com/zillow-preferred/) (search snippets) |
| **Redfin + Rocket** | Rocket owns Redfin. It monetizes the home search through **mortgage attach**: Redfin buyers financing with Rocket Mortgage. It also runs bundled incentives, such as up to $20k savings for buying and selling through Redfin and financing with Rocket. | Q2 2026: Redfin buy-side mortgage attach is **47%**, against a 50% synergy target. Redfin mortgage leads more than doubled year over year in June. Adjusted revenue was $2.8B (all of Rocket). | **[sourced]** [Rocket Q2 2026 release](https://www.nasdaq.com/press-release/rocket-companies-announces-second-quarter-2026-results-2026-08-06), [Q2 call transcript](https://www.fool.com/earnings/call-transcripts/2026/08/14/rocket-companies-rkt-q2-2026-earnings-call-transcript/) (search snippets) |
| Redfin pre-merger | Commission from its own salaried agents plus referral fees from partner agents | Not re-verified this session | **[inference]** background knowledge |
| **CoStar: Homes.com** | Agents and brokers buy a **membership** (advertising). The pitch is "your listing, your lead": buyer inquiries go to the listing agent, and leads are not resold to other agents. Platinum premium advertising was added in Sep 2026. | Q3 2026: Homes.com revenue ~$31M (+50%), 36k+ members (+47%). Only $7M annualized net new bookings. Inside sales reps cut from 655 to 267. CoStar total revenue $952M (+14%). | **[sourced]** numbers: [CoStar Q3 2026 8-K](https://www.sec.gov/Archives/edgar/data/0001057352/000105735226000078/q32026earningspressrelease.htm), [GuruFocus call highlights](https://www.gurufocus.com/news/9146836/costar-group-inc-csgp-q3-2026-earnings-call-highlights-record-ebitda-and-margin-expansion-offset-by-bookings-slowdown) (search snippets). **[inference]** "your listing, your lead" wording is background knowledge, not re-verified (search budget ran out). |
| **CoStar: Apartments.com** | Property managers pay for advertising packages; renters are free. | Revenue growth slowed to 6% in Q3 2026, down from 9% (single source). | **[sourced]** [Investing.com transcript](https://au.investing.com/news/stock-market-news/earnings-call-transcript-costar-group-beats-q3-2026-estimates-shares-fall-93CH-4719399) (search snippet) |
| **Realtor.com (Move / News Corp)** | Agent lead products (e.g. RealPRO Select), seller, new-homes and rental products. Growth comes from revenue per lead. | FY2026 (to Jun 2026): revenue $610M (+11%), lead volume +5%. Q1 FY2027: revenue $160M (+5%), leads −11%, 66M average monthly uniques (−8%). | **[sourced]** [News Corp FY2026 10-K](https://www.sec.gov/Archives/edgar/data/0001564708/000156470826000175/nws-20260630.htm), [Q1 FY2027 release](https://www.sec.gov/Archives/edgar/data/0001564708/000156470826000248/release-q1fy2027.htm) (search snippets) |

**[inference]** The pattern is that the consumer is the product. Every incumbent sells the searcher's intent to an agent or lender. Zillow's own app in ChatGPT exists to feed Premier Agent and Home Loans: tours, agents and financing all hand off to zillow.com (ANALYSIS §4). This is the opening for a fit-first rival. It also explains why "ranking is not for sale" is a credible way to stand apart.

### 2. HiringCafe's model and stance
- **[sourced]** HiringCafe's own FAQ (v9, circa 2023) says: "HiringCafe will always be 100% free for candidates. We make money from employers via promoted listings and Talent Network." — [LinkedIn FAQ post](https://www.linkedin.com/posts/hiring-cafe_faq-v9-1-what-is-hiringcafe-discover-activity-7097966248243732480-2K1x) (search snippet).
- **[sourced]** Hamed calls legacy boards "an advertising model, not a true search model." — [Silicon Gardens](https://www.silicongardens.com/news/new-investment-hiringcafe---no-pay-to-win-in-job-search) (via ANALYSIS). The investor post's title is "No pay-to-win in job search."
- **[sourced]** The AI Talent Agent launched with the $6.8M pre-seed as a free tool for seekers. — [Pulse 2.0](https://pulse2.com/hiringcafe-raises-6-8-million-pre-seed-and-launches-free-ai-talent-agent-for-job-seekers/) (search snippet).
- **[sourced]** A third-party board aggregator (JOIN) lists "No Paid product" for posting to HiringCafe. Employers reach it organically. — [JOIN](https://join.com/en/job-boards/hiring-cafe) (search snippet).
- **[inference]** "Promoted listings" in an old FAQ sits uneasily beside "no pay-to-win." The current public posture is free for seekers, no direct employer posting, and revenue deferred in favour of growth. For homefit, copy the posture (seekers free; fit decides ranking). Do not copy "promoted listings."

### 3. What OpenAI allows in 2026

| Rule | Detail | Tag |
|---|---|---|
| **No ads in plugins** | "Plugins must not serve advertisements and must not exist primarily as an advertising vehicle. Every plugin must deliver clear, legitimate functionality that provides standalone value." | **[sourced]** [Plugin guidelines](https://developers.openai.com/plugins/plugin-guidelines) (search snippet) |
| **No pricing in metadata** | No pricing, subscriptions, free trials, discounts or promotions in plugin names or descriptions | **[sourced]** same (search snippet) |
| **Physical goods only** | "Currently, plugins may conduct commerce only for physical goods." Digital goods and subscriptions are barred, "directly or indirectly (for example, through freemium upsells)." Plugins must not display subscription plans, start subscriptions or promote upgrades. | **[sourced]** [Plugin guidelines](https://developers.openai.com/plugins/plugin-guidelines); [dev forum thread quoting it](https://community.openai.com/t/chatgpt-app-monetization-apps-sdk/1372343) (search snippets) |
| **Existing subscribers OK** | Users may sign in to an existing paid account and use features already included in it. | **[sourced]** same (search snippet) |
| **Checkout** | External checkout on the developer's own domain is the generally available path. An in-chat payment sheet is in beta for select marketplaces. OpenAI is "exploring" digital goods. | **[sourced]** [Monetization docs](https://developers.openai.com/plugins/build/monetization) (search snippet) |
| **Instant Checkout / ACP** | Launched Sep 2025. In Mar 2026 OpenAI moved checkout out of product listings in answers and into apps. Sources disagree on whether Instant Checkout is retired or in limited beta. ACP remains an open spec (OpenAI and Stripe, Apache 2.0, latest version 2026-04-17). | **[sourced]** [OpenAI "Buy it in ChatGPT"](https://openai.com/index/buy-it-in-chatgpt/), [Kleio ACP status](https://www.kleio.ai/article/agentic-commerce-protocol) (search snippets) |
| **High-risk services barred** | Unregulated or abusive financial services, lending or credit-building schemes, debt relief and credit repair, and executing money transfers or trades. Real estate is not listed. | **[sourced]** [Plugin guidelines](https://developers.openai.com/plugins/plugin-guidelines) (search snippet) |
| **OpenAI's own ads** | Announced Jan 16, 2026. Tests began Feb 9 on Free and Go tiers. Self-serve for all US advertisers since May 5, 2026. OpenAI says ads don't influence answers. One guide says real-estate *platform* ads are allowed but single-property ads are not. | **[sourced]** [NBC News](https://www.nbcnews.com/tech/internet/openai-starts-testing-ads-chatgpt-rcna258242); [Keywords Everywhere timeline](https://keywordseverywhere.com/news/chatgpt-updates/chatgpt-ads/); [Seamwire category guide](https://www.seamwire.com/guides/who-can-advertise-on-chatgpt) (search snippets, secondary) |

**[inference]** Four things follow:
- **Paid placement is out.** A homes plugin that ranks paid listings higher, or shows "featured" agents, risks rejection as "serving ads."
- **Paid alerts can't be sold in ChatGPT.** A $5/mo alerts plan cannot be sold or even mentioned inside the plugin.
- **External links are fine.** Linking out to the listing source is allowed, because that is functionality, not an ad.
- **Ads compete with OpenAI.** OpenAI now sells ads itself, so plugin-side ads are both banned and competitive with OpenAI.

### 4. Legal constraints on referral and lead models
- **[sourced]** RESPA Section 8 bars giving or accepting anything of value for referrals of settlement-service business. The CFPB's Feb 2023 advisory opinion says a platform operator receives an illegal referral fee when it presents providers non-neutrally, steers consumers to them, and is paid at least in part for that. This covers lead generation. — [CFPB advisory opinion PDF](https://files.consumerfinance.gov/f/documents/cfpb_respa-advisory-opinion-on-online-mortgage-comparison-shopping-tools_2023-02.pdf), [NatLawReview](https://natlawreview.com/article/cfpb-s-respa-advisory-addresses-digital-mortgage-comparison-shopping-platforms-lead) (search snippets).
- **[sourced]** In the Prospect consent orders, a *flat* monthly "marketing" fee still counted as a referral payment because it was priced on projected referrals. — [NatLawReview](https://natlawreview.com/article/cfpb-s-prospect-respa-consent-orders-eight-key-takeaways) (search snippet).
- **[sourced]** The MBA argues lead generation is not a referral. That is an industry position, not settled law. — [MBA RESPA at 50](https://cdn.ymaws.com/whfdc.org/resource/resmgr/26790-MBA-Policy-RESPA8-Repo.pdf) (search snippet).
- **[inference, unverified]** The CFPB withdrew many guidance documents in 2025. I did not confirm whether this advisory opinion is still in force. The statute applies either way.
- **[sourced]** California generally bars paying non-licensees for licensed activity, including soliciting buyers. The "finder" exception is "very narrow." A Financial Code provision does not authorize mortgage referral fees to unlicensed persons. Many other states are stricter. — [C.A.R. Quick Guide](https://www.car.org/-/media/CAR/Documents/Transaction-Center/PDF/QUICK-GUIDES/Quick-Guide---Referral-Fees.pdf), [first tuesday](https://journal.firsttuesday.us/?p=11457), [Cal. Fin. Code §22602](https://california.public.law/codes/financial_code_section_22602) (search snippets).
- **[inference]** Zillow can take 40% referral fees because it runs licensed brokerages. Broker-to-broker referral splits fall under RESPA's cooperative-brokerage exemption. A solo plugin can't do this without a brokerage license in each state.

### 5. Options for homefit

Scores: Values = fit with HiringCafe values; OpenAI = fit with OpenAI rules.

| Option | Values | OpenAI | Legal risk | Verdict |
|---|---|---|---|---|
| **Referral fees from agents** (Zillow Flex-style, % of commission) | Low: sells the user's intent and pushes ranking toward paying agents | Medium: the off-ChatGPT handoff is OK, but "featured agent" in the plugin reads as an ad | **High:** RESPA §8 plus state license needed | Reject |
| **Mortgage or insurance affiliate** (per lead or funded loan) | Low–medium: a useful tool, but conflicted | Medium: links are OK; it cannot steer | **High:** mortgage is a settlement service; RESPA §8 and state lending-referral rules apply; insurance referrals need producer licensing **[inference]** | Reject for now; offer neutral payment *math* instead |
| **Sold lead-gen** (sell buyer contacts to agents) | **Very low:** the opposite of "not an advertising model" | Low: conflicts with "minimal data" | High | Reject |
| **Paid placement / featured listings** | **Very low:** pay-to-win | **Prohibited:** "must not serve advertisements" | Low | Reject |
| **Consumer subscription** (alerts, saved searches) | Medium: HiringCafe keeps seekers free | **Can't sell or promote in the plugin.** Only existing subscribers can sign in. | Low | Keep alerts free |
| **Data / API** (description-extracted attributes, freshness signals) | High: it is the product's own technique | N/A: off-platform | **Medium:** listing data licences usually ban resale **[inference]** | Later, only for data homefit derives itself |
| **B2B SaaS for listing agents and brokerages**, flat fee: buyer-demand analytics ("buyers near you ask for 'fenced yard'; your listing doesn't mention it"), listing-quality fixes, routing inquiries to the *listing* agent at no per-lead charge | **High:** mirrors "employers pay, seekers free," and ranking stays fit-only | High: nothing sold or shown in ChatGPT | **Low–medium:** priced on seats or listings, not on referrals, to stay clear of the Prospect pattern **[inference]** | **Recommend** |

### 6. Recommended README text (2–3 sentences)
> homefit is free for home searchers and ranking is never for sale: no promoted listings, no sold leads, no ads in ChatGPT (which OpenAI's plugin rules also forbid). If it became a business, revenue would come from a flat-fee subscription for listing agents and brokerages — buyer-demand insights from what people actually ask for and listing-quality fixes — while buyer inquiries go straight to the listing agent at no charge. We would deliberately avoid per-lead or per-closing referral fees, which carry RESPA Section 8 and state-licensing risk and would bend ranking toward whoever pays.

## What this means for homefit
1. Keep the plugin free of anything that looks like an ad: no "featured," "sponsored" or "partner agent" UI, and no pricing in the name or description.
2. Contact CTAs go to the listing source or listing agent. Never route to a third-party "partner."
3. Offer the full monthly-cost calculation (mortgage, tax, insurance, HOA) as neutral math. Name no lenders and include no affiliate links.
4. Log demand signals (aggregated criteria and the attributes users ask for) as the seed of the B2B product. Store no personal data. This doubles as the "what we'd measure" section.
5. Put the 3-sentence monetization paragraph (above) in the README under "Business model." Keep it short. Ali asked about the ChatGPT experience, not a business plan.
6. Don't build any payment or subscription code for the take-home.

## Open questions and limits
- **Network blocks.** WebFetch could not reach developers.openai.com, hiringcafe.com, linkedin.com, sec.gov-adjacent outlets and others from this session. Every figure above comes from **search snippets** of the cited pages, not full reads. Spot-check the Zillow and CoStar 8-K numbers before quoting them.
- **Search budget.** The shared web-search budget ran out before I could verify:
  - Homes.com's current "your listing, your lead" wording and membership pricing
  - Zillow's full-year 2025 Premier Agent and ShowingTime+ revenue lines
  - Redfin's partner-agent referral fee
  - Whether the CFPB 2023 RESPA advisory opinion is still in force
- **Instant Checkout.** Its status is contested across sources (retired vs limited beta).
- **Ad eligibility.** The category rules for OpenAI's ads product come from secondary guides only.
- **Not legal advice.** The RESPA and state-law points summarise public guidance. Any real referral or lead model needs counsel.
