# How Ali and HiringCafe will judge the submission

**Bottom line:**
- Ali has already shipped this exact product shape for jobs. HiringCafe's ChatGPT app and Claude connector use two public, read-only tools (`search_jobs`, `get_job_details`) with a large structured filter set, need no login to search, never take actions, and log tool success and result counts. He will compare homefit with his own app, so match that shape and beat it on criteria extraction and explanation. **[sourced + inference]**
- The values he states in his own words are narrow and consistent. Get listings straight from the source, kill ghost and stale listings, listen to real users, and ship fast. Expect him to judge freshness, honesty and speed of iteration, not visual polish. **[sourced]**
- HiringCafe's engineering job posts ask for people who are "obsessive about details, quality, and correctness," who ship full-stack products, and who build retrieval and LLM-agent systems. They describe the company's own product as "fast, comprehensive, honest, and actually useful." Treat those four words as the hidden rubric. **[sourced, job listings]**
- Weight the work toward the conversation: query understanding (25%), result honesty and freshness (20%), and ChatGPT-native UX (20%). Product judgment in the README comes next (15%), then reliability and ease of trying it (10%), and finally code quality and observability (10%). **[inference]**
- The submission is a hosted MCP URL that works without login, a 2–3 minute Loom of real multi-turn chats, and a README that says what homefit does better than Zillow's ChatGPT app, what it cut, and what it would measure. **[inference]**

## Questions this answers
- What does HiringCafe's own ChatGPT app do, and how was it received?
- What have Ali Mir and Hamed Nilforoshan said publicly about product, AI search and hiring?
- What does HiringCafe look for in engineers?
- Which product principles show in the product?
- How should homefit weight its effort, and what must the submission include?

## Findings

### 1. HiringCafe's ChatGPT app and Claude connector (extends ANALYSIS §3)

| Aspect | What is public | Tag |
|---|---|---|
| Existence | The privacy policy names a "HiringCafe Job Search app for ChatGPT" and a "HiringCafe Job Search Claude Connector." | **[sourced]** [privacy policy](https://hiringcafe.com/private-policy) (search snippet; ANALYSIS read it directly) |
| Docs | HiringCafe runs a documentation hub with separate pages for the Claude connector and for a **Muse** connector. The ChatGPT app is described as one of several assistant integrations of the same service. | **[sourced]** [docs hub](https://hiringcafe.com/documentation), [Claude connector docs](https://hiringcafe.com/documentation/hiringcafe-claude-connector), [Muse connector docs](https://hiringcafe.com/documentation/hiringcafe-muse-connector) (search snippets) |
| Tools | "Two public job-search tools and three optional account tools." A third-party directory names the public ones `search_jobs` and `get_job_details`. | **[sourced]** [Claude connector docs](https://hiringcafe.com/documentation/hiringcafe-claude-connector) (search snippet); [apppage.net listing](https://apppage.net/ai/claude/connector/hiringcafe) (search snippet) |
| Filters | Role, skills, location, workplace arrangement, compensation, employment type, experience, education, company, industry, funding and posting date. The Muse page adds seniority, posting age, headcount, organization type, funding stage and investors. Filters work without a keyword and then return the newest matches first. | **[sourced]** [docs hub](https://hiringcafe.com/documentation), [Muse connector docs](https://hiringcafe.com/documentation/hiringcafe-muse-connector) (search snippets) |
| Privacy posture | HiringCafe receives only "the structured search criteria or job ID" from each tool call, not the rest of the conversation. All tools are read-only. The app "do[es] not submit applications": users apply on HiringCafe. | **[sourced]** [Claude connector docs](https://hiringcafe.com/documentation/hiringcafe-claude-connector), [privacy policy](https://hiringcafe.com/private-policy) (search snippets) |
| Directory listing | I could not confirm a page in the chatgpt.com/plugins directory. Search found directory pages for other hiring apps (Dover, 100Hires) but not for HiringCafe. | **[sourced]** negative result; e.g. [Dover plugin page](https://chatgpt.com/plugins/plugin_asdk_app_6a4d629a6d208191ae050b699e821285) |
| Announcement or reception | I found no launch post, r/hiringcafe thread, Product Hunt launch, or X/LinkedIn post about the ChatGPT app. A community-built "HiringCafe MCP" that parses public HTML predates or runs alongside it. | **[sourced]** negative result; [community MCP blog](https://blog.maaz.sh/blog/06-hiring-cafe-mcp), [Glama listing](https://glama.ai/mcp/servers/maazghani/hiring-mcp.cafe) (search snippets) |
| Competitive context | Indeed, ZipRecruiter (Mar 2026), Upwork (Apr 2026) and Wizehire all launched ChatGPT apps. ChatGPT also has built-in US job search. | **[sourced]** [Indeed](https://www.indeed.com/news/releases/indeed-launches-app-in-chatgpt), [ZipRecruiter](https://www.businesswire.com/news/home/20260319526585/en/ziprecruiter-launches-chatgpt-app-for-ai-powered-job-discovery/), [Upwork](https://www.upwork.com/blog/upwork-brings-its-talent-marketplace-to-claude-and-chatgpt) (search snippets) |

**[inference]** These design choices are deliberate, and homefit should copy them:
- Few tools, with a rich filter schema
- Filters-only queries allowed
- Read-only access
- Minimal data received
- The action is handed off to the source site
- One backend serving ChatGPT, Claude and Muse

**[inference]** The quiet launch suggests Ali treats the ChatGPT app as distribution infrastructure, not a marketing event. He will care more that it works than how it looks.

### 2. What the founders have said themselves

| Statement | Source | Tag |
|---|---|---|
| Ali's blog post "Scaling HiringCafe from 0 to 1M+ users" says the first version had one user (him). He relaunched repeatedly, ignored well-meaning advice, and built around feedback from people actually job hunting. | [blog.hiring.cafe](https://blog.hiring.cafe/p/scaling-hiringcafe-from-0-to-1m-users) (search snippet; full text blocked) | **[sourced]** |
| The same post credits growth to one channel, r/HiringCafe, which he used for announcements, critical feedback and success stories. It reports 1.3M+ MAU and 68K+ members with zero marketing spend at the time of writing. | same | **[sourced]** |
| "All of our jobs are scraped directly from employers' career page sites." Employers cannot post. He presents this as the key difference from Indeed and LinkedIn. | same | **[sourced]** |
| On Reddit, Ali (as `alimir1`): "One of the major reasons why we started HiringCafe was to crack down on ghost jobs." He adds that employers can never post directly; jobs are scraped from their sites. | [r/hiringcafe feature-request thread via Redlib mirror](https://axebps-redlib.hf.space/r/hiringcafe/comments/1iid1z6/feature_request) (search snippet, date unclear) | **[sourced]** |
| An early Medium post by Ali describes the site as one that "regularly scrapes thousands of jobs from companies' career pages, summarizes job descriptions using AI, and lets you apply directly." | [Medium, @alimirio](https://medium.com/@alimirio/how-to-find-remote-jobs-15de1b1009) (search snippet) | **[sourced]** |
| Hamed: the information in each scraped post is "extracted and summarized using AI, which makes personalized filtering easy." The priority is job seekers, not employers. | [Business Insider India, Aug 2024](https://businessinsider.in/careers/news/an-ex-meta-engineer-and-stanford-ph-d-student-built-a-bot-in-a-bid-to-take-on-big-job-sites-and-put-the-power-in-the-hands-of-job-seekers/amp_articleshow/112809663.cms) (search snippet) | **[sourced]** |
| Hamed introduced himself as co-founder in a "Hello from Stanford" AMA on r/hiringcafe. | [Redlib mirror](https://redlib.snake-cloud.ts.net/r/hiringcafe/comments/1hfx8rn/hello_from_stanford_ama) (search snippet only) | **[sourced]**, content unread |
| Talks or podcasts | None found for Ali or Hamed. | negative result |
| Statements on ChatGPT apps, MCP or take-homes | None found. | negative result |

**[inference]** Ali's own story is "ship a crude version, put it in front of real users, iterate on their complaints." A take-home that shows iteration will read as on-brand. Evidence would be: "I tested these 15 real prompts, these 4 failed, here is what I changed." A take-home that shows only a finished artifact will not.

### 3. What HiringCafe looks for in engineers

| Signal | Source | Tag |
|---|---|---|
| Mission line in job posts: "a 100× better job search engine that is fast, comprehensive, honest, and actually useful." | [Teal listing](https://tealhq.com/job/founding-full-stack-product-engineer_7ea1a575a262432fefe9638f07c15d38d5811) (search snippet) | **[sourced]** |
| Founding Full-stack / Product Engineer: "take ownership of full-stack development from day one," React/Next.js and backend skills, "proven experience shipping full-stack products," "obsessive about details, quality, and correctness." | [Built In](https://builtin.com/job/founding-full-stack-product-engineer/9573843), [Teal](https://tealhq.com/job/founding-full-stack-product-engineer_7ea1a575a262432fefe9638f07c15d38d5811) (search snippets) | **[sourced]** |
| Founding Backend/Infra: web crawlers and recommender systems; "able to learn fast and go deep on unfamiliar problems." Founding ML / AI Search: retrieval infrastructure and LLM agents. | [Built In backend](https://builtin.com/job/founding-backend-infra-engineer/9573834), [Built In ML](https://builtin.com/job/founding-machine-learning-ai-search-engineer/9573790) (search snippets) | **[sourced]** |
| In-office in Cupertino. Pay bands run IC1 $130–150k to IC3 $200–300k plus equity (posted around May 2026). | [Career.com](https://www.career.com/job/hiringcafe/founding-full-stack-product-engineer/j202605251816004623274) (search snippet) | **[sourced]** |
| Glassdoor or interview-process reports | None found. | negative result |

**[inference]** The take-home is probably the main technical signal for a founding product-engineer role. "Correctness" and "honest" point to three tests: every listing is real, every filter is actually applied, and you say when you are unsure.

### 4. Product principles visible in HiringCafe
- **Source-of-truth data.** Jobs are scraped from career pages and employers cannot post. **[sourced]** (blog, Reddit above)
- **Ghost-job hostility.** This was a founding reason. ANALYSIS notes that HiringCafe tracks the original post date and filters reposts. **[sourced]**
- **AI-extracted filters.** An LLM extracts structured fields from description text, and the user filters on those fields. **[sourced]** (Hamed, BI)
- **Free for seekers.** An early FAQ says HiringCafe is "100% free for candidates" and earns from employers "via promoted listings and Talent Network." This sits awkwardly beside the "no ads" positioning, and the FAQ is old (v9, circa 2023). **[sourced]** [LinkedIn FAQ post](https://www.linkedin.com/posts/hiring-cafe_faq-v9-1-what-is-hiringcafe-discover-activity-7097966248243732480-2K1x) (search snippet). See 08-monetization.md.
- **Community-led speed.** Roadmap and feedback run through r/hiringcafe, and ANALYSIS notes fixes "within a matter of hours." **[sourced]**
- **Instrumented AI surfaces.** The ChatGPT app logs tool success, result counts and filter categories to PostHog. **[sourced]** (ANALYSIS §3)

### 5. Weighted rubric [inference]
These weights are my estimate, not Ali's.

| # | Criterion | Weight | What "great" looks like | Evidence to show |
|---|---|---|---|---|
| 1 | **Criteria understanding** | 25% | It handles any stated criterion: hard filters, soft preferences, and description-only facts ("no HOA," "new roof"). Applied filters are shown back, and ambiguity gets one clarifying question, not five. Zero results come with "relax X?" | Loom of 4–5 messy prompts; a table in the README of 15+ test prompts and how each was handled |
| 2 | **Honest, fresh results** | 20% | Only real listings from a licensed source. Each one shows its source, last update and days on market. Sold or stale listings are excluded. No invented numbers, and "unknown" is said out loud. | Listing card fields; a README section on how stale data is handled |
| 3 | **ChatGPT-native UX** | 20% | Inline carousel of 3–8 cards, then a fullscreen map and list. Refinement keeps context, and widget buttons send follow-ups. Follows the UI guidelines. Tools still work without the widget. | Loom; screenshots in ChatGPT web and mobile |
| 4 | **Product judgment** | 15% | A clear one-liner on what homefit beats Zillow at. An explicit cut list. Fair-housing handling. A plausible business model that fits the no-ads stance. | README |
| 5 | **Reliability and ease of trying** | 10% | A hosted URL that works on first try with no login, fast responses (p50 under 3 s for search), and graceful errors when the API quota runs out | A connector URL in the README; a health endpoint |
| 6 | **Engineering quality and observability** | 10% | Small tool surface, typed schemas (`outputSchema`), tests for criteria parsing, and logs of tool success and result counts as HiringCafe does | Repo structure, tests, a metrics section |

### 6. Submission checklist [inference]
**Demo and Loom (2–3 min)**
- [ ] Open on a messy, real prompt, not "homes in Austin."
- [ ] Show filter chips, "why it matches," and a "watch out" line.
- [ ] Show a refinement turn ("cheaper," "closer to X") and a compare turn.
- [ ] Show one zero-results recovery and one fair-housing-sensitive prompt handled well.
- [ ] Show Zillow's app on the same prompt for 10 seconds, briefly and fairly.

**README**
- [ ] Put the connector URL and "add it in ChatGPT in 3 steps" at the very top.
- [ ] Give a one-line pitch and a "vs Zillow in ChatGPT" line.
- [ ] Draw the architecture: data source, MCP server, tools, widget.
- [ ] Explain design decisions: tool split, display modes, what goes to the model vs the widget.
- [ ] Name the data source, its freshness, and its limits.
- [ ] List what was cut and why, and what comes next.
- [ ] Say what you'd measure: tool success, result counts, zero-result rate, refinement rate, clicks to listing.
- [ ] Give the monetization stance in 2–3 sentences (see 08).
- [ ] Include the prompt test table.

**Hosting and reliability**
- [ ] Use an always-on host (no cold start over 5 s), with HTTPS.
- [ ] Allowlist the widget origin generated from the server URL (Dec 15 change; ANALYSIS §5).
- [ ] Cache API results; handle rate limits and quota exhaustion with a clear message.
- [ ] Keep it running for at least two weeks after submission.

**Red flags to avoid**
- [ ] Fake or seeded listings, or scraped Zillow/Redfin data
- [ ] Login before the first search
- [ ] Ranking or describing neighborhoods by demographics or "safety"
- [ ] Custom fonts or logo in the widget, or an oversized carousel
- [ ] A tool that only works with the widget
- [ ] A demo that is all widget and no conversation
- [ ] No written tradeoffs
- [ ] A broken URL on the day Ali tries it
- [ ] Over-claiming AI ("understands everything") without a failure list

## What this means for homefit
1. Mirror HiringCafe's tool shape: one `search_homes` tool with a rich, typed filter schema, plus one `get_home_details`. Both are read-only, need no login, and the action is handed off to the listing source.
2. Treat "extract facts from the description text" as the headline feature. It is HiringCafe's own core technique, applied to homes.
3. Show freshness on every card: source, listed date, days on market, last updated. Exclude off-market listings by default. This is the ghost-job principle for homes.
4. Log tool name, success, result count and the filter categories used (not the raw prompt). Mention this in the README as "the same signals HiringCafe tracks."
5. Put a prompt test table in the README with failures and fixes. It shows the founder's own iterate-with-users loop.
6. Spend polish time on conversation turns (refine, compare, zero-results) before widget visuals.
7. Pre-flight: test the hosted URL from a fresh ChatGPT account the evening before submission.

## Open questions and limits
- **Network blocks.** WebFetch could not reach hiringcafe.com, blog.hiring.cafe, substack.com, medium.com, linkedin.com, Reddit mirrors, businessinsider.in, builtinsf.com or apppage.net from this session. Everything from those pages comes from **search snippets**, not full reads. The exact `search_jobs` parameter list is unverified.
- **Search budget.** The shared web-search budget ran out before I could check Product Hunt, X, or Glassdoor directly.
- **ChatGPT directory.** I could not confirm whether HiringCafe's app is publicly listed in the ChatGPT plugin directory or only available via a connector URL or dev mode.
- **No first-person views from Ali** on ChatGPT apps, MCP, AI ranking or take-homes. The rubric weights are inference.
- **Old monetization FAQ.** The "promoted listings" FAQ line is old (circa 2023) and may no longer reflect current practice.
- **Uncorroborated Blind post.** A Blind post found in search attributes "zero revenue" to the founders, but its text was garbled and named a different co-founder, so I treated it as unreliable and did not use it.
