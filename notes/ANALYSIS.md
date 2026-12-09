# What Ali Mir wants to see in the homes take-home

**Brief:** Build a ChatGPT plugin that finds US homes for any criteria the user names. "We're particularly interested in the experience of using it through ChatGPT."
**Due:** Friday, Dec 11, 2026.

**Bottom line:** Ali already runs HiringCafe's own ChatGPT app, and he describes HiringCafe as "Zillow for jobs." He is effectively asking you to do HiringCafe's job for homes. He will judge three things:
- Can you turn messy natural-language criteria into real filters?
- Is the data honest and fresh?
- Do you make good product calls specific to the ChatGPT surface?

The bar to beat is Zillow's app, which is already in ChatGPT.

Tags: **[fact]** has a source; **[inference]** is my reading of the facts.

---

## 1. What to build [inference]

1. **Natural language in, applied filters shown back.**
   - Turn "3bd near Caltrain, under $1.6M, good schools, not on a busy road" into explicit criteria, and show them back as chips.
   - Say which criteria were hard filters and which only affected ranking.
   - When nothing matches, say which constraint to relax.
2. **Carousel inline; map plus list in fullscreen.**
   - Each card gets a "why it matches" line and an honest "watch out" line (for example: 45 min commute, flood zone).
3. **Refinement that keeps context.**
   - Examples: "cheaper," "closer to the park," "compare #2 and #4," "what would my monthly payment be?"
   - Widget buttons send these through `sendFollowUpMessage` or a tool call.
4. **Criteria Zillow can't filter on:**
   - Commute time
   - Schools
   - Flood and fire risk (FEMA)
   - Walkability
   - Full monthly cost: mortgage, tax, insurance, HOA
   - Facts an LLM extracts from the listing description, such as "new roof 2022," "no HOA," "fenced yard." This mirrors how HiringCafe builds its job filters.
5. **Honest data.**
   - Use real US listings from a licensed API; RentCast has a free tier covering sale and rental listings ([docs](https://developers.rentcast.io)).
   - Show the source, the last-updated time and days on market. Never invent listings.
   - Follow fair-housing rules: don't rank on demographics, and handle "safe neighborhood" requests carefully.
6. **Easy for Ali to try.**
   - A hosted MCP server he can add to ChatGPT himself
   - Searching works without a login
   - A 2–3 minute Loom of real conversations
   - A README covering:
     - The design decisions
     - What you cut, and why
     - What you'd measure: tool success rates and result counts, as HiringCafe does

**Avoid:**
- A polished widget with a weak conversation. The brief stresses the chat experience.
- Scraping Zillow or Redfin. It breaks their terms and contradicts Ali's "straight from the source" stance.
- Stale or invented listings.
- A login before the first search.
- No written tradeoffs. Ali is a 0→1 builder and will want to see your judgment.

## 2. Why: what Ali cares about

- **[fact]** Ali co-founded HiringCafe. He is a self-taught engineer who led launches at Meta, DoorDash and Rippling, and he prefers 0→1 product work. — [Silicon Gardens](https://www.silicongardens.com/news/new-investment-hiringcafe---no-pay-to-win-in-job-search), [Revive](https://therevive.substack.com/p/hiringcafe-is-ready-for-this-moment)
- **[fact]** HiringCafe claims 2M+ monthly users with no paid marketing. It raised a $6.8M pre-seed led by Spark. It ships fixes "within a matter of hours," and it publishes its roadmap to a subreddit of about 83k members. — Silicon Gardens, Revive
- **[fact]** Ali views HiringCafe through the Zillow lens: infrastructure to capture every job on earth. — Revive

How HiringCafe's values map to homes:

| HiringCafe value (sourced) | What it means for the homes app |
|---|---|
| Jobs come straight from company career pages, and the metadata is pulled from the description itself. — Revive | Show each listing's source. Extract hidden attributes from the description text. |
| It kills ghost jobs: it tracks the original post date and filters out reposts. — Silicon Gardens, Revive | No sold or stale listings. Show days on market and price cuts. |
| "Considerable time in AI that powers their search filters." — Revive | Turn natural-language criteria into structured filters, and show what was applied. |
| Legacy boards run "an advertising model, not a true search model" (co-founder Hamed Nilforoshan). — Silicon Gardens | Rank by fit to the user, with no promoted listings, and explain each match. |
| Weak filters at the incumbents are a core complaint. — Revive | Support commute, risk, schools and lifestyle criteria. |

## 3. HiringCafe already ships a ChatGPT app

- **[fact]** The [privacy policy](https://hiringcafe.com/private-policy) (updated Nov 13, 2026) describes a HiringCafe Job Search app for ChatGPT, plus a Claude connector.
  - Public tools need no account. They run keyword search with a large set of structured filters and fetch one job by ID.
  - The app can show results in a fullscreen list.
  - Optional OAuth adds read-only access to saved searches, saved jobs and résumé summaries. The tools "cannot submit an application or change account or job data."
  - It logs tool name, success, result counts and filter categories to PostHog, an analytics service.
- **[inference]** Ali has already learned which tool shapes work and where a widget helps. A generic "LLM wraps an API" demo won't impress him.

## 4. The bar: Zillow in ChatGPT

- **[fact]** Zillow is the only real estate app in ChatGPT; it launched in October 2025. — [Zillow](https://www.zillow.com/news/zillow-becomes-first-real-estate-app-in-chatgpt/)
  - You invoke it with prompts like "Zillow, show me homes in Kansas City."
  - It shows photos, a map, details and price, sorted "the same way they are on Zillow."
  - Its built-in filters cover only location and sale versus rent. Everything else is refined in chat.
  - Tours, agents and financing hand off to zillow.com.
- **[fact]** Zillow runs a fair-housing classifier on the neighborhood text ChatGPT generates. — [Zillow Group](https://www.zillowgroup.com/news/zillow-in-chatgpt-fair-housing)
- **[inference]** Zillow leaves gaps you can win on:
  - Arbitrary criteria
  - Ranking that explains itself
  - Side-by-side comparison
  - Affordability math
  - Commute fit

  Expect Ali to ask what you did better than Zillow, and have a one-line answer ready.

## 5. Platform rules (OpenAI now calls apps "plugins")

- **[fact]** The Apps SDK docs are now titled **Plugins**. They build on the **MCP Apps** standard: `_meta.ui.resourceUri` plus the `ui/*` postMessage bridge, with `window.openai.*` kept for ChatGPT-only extras. — [changelog](https://developers.openai.com/apps-sdk/changelog), [build guide](https://developers.openai.com/apps-sdk/mcp-apps-in-chatgpt)
- **[fact]** The build guide's own worked example is real-estate listing cards plus a map. It recommends splitting tools:
  - **Data tools** return `structuredContent` with an `outputSchema`.
  - Separate **render tools** carry the UI.
  - Tools must stay useful without the UI.
- **[fact]** The [UI guidelines](https://developers.openai.com/plugins/concepts/ui-guidelines) say:
  - Inline carousel: 3–8 items, an image on every item, at most three lines of metadata and one CTA.
  - Fullscreen is meant for "an interactive map with pins" and real estate browsing.
  - Use system fonts and colors, no logo, WCAG AA contrast and alt text.
  - Start with the smallest display mode that works.
- **[fact]** ChatGPT is moving apps to widget origins generated from the MCP server URL. Allowlists must include the generated origin by **Dec 15**, so build with it from the start. — changelog
- **[inference]** Breaking these rules (custom fonts, a 20-card carousel, a logo in the widget) signals that you didn't read the docs.

## Limits of this research

- I found no first-person writing by Ali. His views come from an enthusiast's blog (Revive) and an investor's announcement (Silicon Gardens), and both are promotional.
- HiringCafe's home page and its ghost-jobs article returned 403 errors, so I couldn't read them directly.
