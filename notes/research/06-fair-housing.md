# Fair-housing constraints for an AI home search

Researched Dec 9, 2026. This session could not reach hud.gov, federalregister.gov, law.cornell.edu, zillowgroup.com, nar.realtor or openai.com, and the shared web-search budget ran out early. Sources are GitHub-hosted primary material (Zillow's open-source classifier; a full-text copy of GAO-25-107196), plus dated secondary compilations on GitHub that cite the Federal Register and HUD documents. Every claim from a secondary compilation says so. Claims from memory are tagged **[inference]**. See Limits.

**Bottom line:**
- **Filter on the home and the place, never on the people.** Beds, price, commute, flood zone, assigned school and step-free entry are fine. Any criterion that describes who lives nearby (race, religion, kids, language, "diverse") is declined and redirected to an objective feature.
- **The statute didn't change, but HUD's guidance did.** HUD withdrew its 2024 AI-advertising guidance (effective Sept 17, 2025, published Apr 6, 2026). In Apr 2026 it also said truthful, equal sharing of crime and school data isn't by itself steering. Private plaintiffs, state agencies and courts are not bound by that. Build to the statute plus state law, not to the current federal enforcement posture.
- **Schools: yes, with a source and date. Crime: no filter, no ranking, link out only. Demographics: never shown, never used in ranking.**
- **Copy Zillow's guardrail shape:** a fast classifier or stop list on the user request and on the model's neighborhood text, plus a fair-housing system prompt. Zillow open-sourced the framework (BERT/RoBERTa, 10 violation classes); the trained weights are on request only.
- **Show Ali the policy:** a one-screen policy table in the README and two demo turns ("safe, family-friendly area" → handled gracefully). This is cheap and signals judgment.

## Questions this answers
1. What do the Fair Housing Act (§804(c) advertising, steering) and HUD guidance require, and what changed in 2025–2026?
2. Which classes are protected federally, and which do states add?
3. What do Zillow, NAR and OpenAI do or require?
4. How should the plugin handle each risky request? (policy table)
5. Which data is safe to show as fact, and which is risky?

## Findings

### 1. The law and its current status

**Statute and regulations (unchanged):**
- §3604(c) bars making, printing or publishing "any notice, statement, or advertisement… with respect to the sale or rental of a dwelling that indicates any preference, limitation, or discrimination" based on a protected class. [inference: standard text; Cornell LII not reachable. The text is quoted and marked verified in [PropertyAI lexicon research](https://github.com/bujinwang/PropertyAI/blob/main/docs/research/fair-housing-listing-lexicon.md), Oct 2026]
- The single-family and owner-occupant exemptions in §3603 do **not** exempt anyone from §3604(c). [sourced, secondary: [syntaqx fair-housing chapter](https://github.com/syntaqx/syntaqx.com/blob/main/content/books/property-tech/fair-housing.md), "as of October 2026"]
- **Steering**, 24 CFR 100.70: steering "by word or conduct", including discouraging people or exaggerating drawbacks. The standard test for a statement is whether an "ordinary reader/listener" would read it as a preference, and it has no intent element on its face. [sourced, secondary: PropertyAI lexicon, citing 24 CFR 100.70 and case law via HUD 2024 guidance n.19]
- **Neutral-sounding words can still be proxies.** "'Great schools', 'safe neighborhood', 'exclusive community'… are risky because of what they correlate with." [sourced, secondary: PropertyAI lexicon]
- **Ad rules:** 24 CFR 100.75 covers words, images and media selection. The old word-list regulation (24 CFR part 109) was removed in 1996. [sourced, secondary: PropertyAI lexicon]
- **The 1995 HUD "Achtenberg" memo on §804(c) ads** was not among the withdrawn documents. It names illegal phrasings ("white family home", "Christian home", "no wheelchairs", adults/couples/singles preferences). It also names **explicitly lawful** ones: "master bedroom", "family room", "mother-in-law suite", "walk to bus stop", "kosher meals available", "apartment complex with chapel", "wheelchair ramp". [sourced, secondary: [tran_real_estate fair-housing research](https://github.com/wolfwdavid/tran_real_estate/blob/main/.planning/phases/05-ai-layer-providers-streaming-fair-housing-guardrails/05-RESEARCH.md), which extracted the memo text, Oct 2026]
- **Platform liability:** a site that itself elicits or filters on protected traits can be liable as the publisher. CDA §230 does not cover content the site helps develop. *Fair Housing Council v. Roommates.com* (9th Cir. 2008) is the classic case. [inference, from memory; not re-verified]
  - Implication for homefit: the plugin's own filter schema and its generated text are homefit's speech, not user content.

**HUD's 2024 AI guidance and what happened to it:**
- In April 2024, HUD FHEO issued two documents. One covered advertising through digital platforms: targeting, ads that "steer individuals toward specific neighborhoods", and a call for platforms to test delivery. The other covered tenant screening with AI/ML. [sourced] [GAO-25-107196](https://www.gao.gov/products/gao-25-107196), Jul 2025 (read via a [full-text copy](https://github.com/artur-shlyapnikov/hn-distill/blob/main/data/raw/articles/45075664.md))
  - GAO saw the screening guidance removed from HUD's site in Feb 2025. HUD gave two explanations: (1) taken down during a review for consistency with an executive order; (2) a website update, with the guidance "remained in effect". [sourced] GAO-25-107196
  - The screening guidance had been issued under EO 14110, which EO 14148 rescinded on Jan 20, 2025. [sourced] GAO-25-107196
- **Withdrawal:** FHEO withdrew eight guidance documents, **including the 2024 digital-platform advertising guidance**, effective **Sept 17, 2025**. The withdrawal was published at 91 FR 17291 (Apr 6, 2026, Docket FR-6571-N-01). The notice says withdrawn documents "should not be relied upon as authoritative", while "any actions that do not comply with the text of the Fair Housing Act continue to be subject to enforcement." [sourced, secondary: [PropertyAI lexicon](https://github.com/bujinwang/PropertyAI/blob/main/docs/research/fair-housing-listing-lexicon.md) and [syntaqx chapter](https://github.com/syntaqx/syntaqx.com/blob/main/content/books/property-tech/fair-housing.md), which agree]
  - The same notice withdrew HUD's 2021 sexual-orientation/gender-identity statement. [sourced, secondary: PropertyAI lexicon]
  - The status of the **screening** guidance is murky. It isn't in the eight-document table, but HUD no longer presents it as current. [sourced, secondary: PropertyAI lexicon]
- **HUD Office of General Counsel (OGC) withdrawals:** OGC withdrew 13 documents effective Sept 25, 2025 (91 FR 44867, Jul 17, 2026). They include the Nov 2024 source-of-income guidance and the 2016 limited-English-proficiency and criminal-records guidance. [sourced, secondary: syntaqx chapter]
- **Disparate impact:** HUD proposed repealing 24 CFR 100.500 (91 FR 1475, Jan 14, 2026), with a supplemental proposal in Aug 2026. Whether a final rule has issued is unverified. [sourced, secondary: syntaqx chapter; PropertyAI lexicon]
- **Crime and schools:** HUD's Apr 24, 2026 Dear Colleague letter (Asst. Sec. Trainor) says agents "do not violate the Fair Housing Act merely by discussing… the prevalence of crime or the quality of schools in neighborhoods". Steering requires different treatment "because of" a protected trait, and "equal, truthful sharing" of crime or school data shouldn't be found discriminatory. [sourced, secondary: PropertyAI lexicon, which quotes the HUD PDF]
  - This is a policy statement, not a regulation. It does not bind private plaintiffs or state and local agencies. [sourced, secondary: same]

**What this means:** federal enforcement risk is lower than in 2024. Legal exposure is not, because of private suits (2-year window), state civil-rights agencies (CA, NY, IL, WA are active), and reputational risk. [inference] HiringCafe, a startup co-founded by someone who shipped at Meta (whose housing-ad case went to DOJ), will notice whether you thought about this. [inference]

### 2. Protected classes

| Level | Classes | Source |
|---|---|---|
| Federal FHA | Race, color, religion, sex, national origin, familial status (kids under 18, pregnancy), disability ("handicap") | [sourced, secondary: syntaqx chapter]; also mirrored in [Zillow classifier labels](https://github.com/zillow/fair-housing-guardrail/blob/main/fair_housing_guardrail/data/constants.py) |
| Sex incl. sexual orientation / gender identity | HUD's 2021 statement withdrawn; coverage now depends on litigation | [sourced, secondary: PropertyAI lexicon] |
| Common state/local additions | Source of income (incl. vouchers), age, marital status, sexual orientation, gender identity, military/veteran status, citizenship/immigration status, primary language, genetic info (California's list) | [sourced, secondary: syntaqx chapter on CA FEHA] |
| Source of income | Covers >57% of voucher holders (PRRAC, Mar 2026). States added since 2018 include NY, CA, CO, RI, MD, VA, IL | [sourced, secondary: syntaqx chapter citing PRRAC] |
| Exemption to know | Housing for older persons (62+, or 55+ with 80% occupancy) may lawfully advertise as such | [sourced, secondary: PropertyAI lexicon citing 42 USC 3607] |

Zillow's classifier adds two classes: "veteran status" and "housing assistance" (vouchers). It also adds two non-class categories: "politics" and "offensive". [sourced] [Zillow constants.py](https://github.com/zillow/fair-housing-guardrail/blob/main/fair_housing_guardrail/data/constants.py)

### 3. What industry players do

**Zillow:**
- Runs a fair-housing classifier on the neighborhood text ChatGPT generates for the Zillow app. [sourced via ANALYSIS.md → [Zillow Group](https://www.zillowgroup.com/news/zillow-in-chatgpt-fair-housing)]
- Zillow's AI mode (Mar 25, 2026) runs a real-time Fair Housing Classifier on **both user questions and AI answers**. [sourced, secondary: [Kvundi Zillow UX notes](https://github.com/Kvundi/Apart-Ments/blob/main/research_notes/Zillow%20features%20for%20Apart%20Ments/zillow_buyer_search_ux.md), citing Zillow's press release]
- Open-source **Fair Housing Guardrail**: [sourced] [zillow/fair-housing-guardrail](https://github.com/zillow/fair-housing-guardrail)
  - A stop list plus a fine-tuned classifier: binary BERT-base, or multi-class RoBERTa-large with 10 non-compliant classes.
  - Trained "to address the risk of illegal 'steering'".
  - Recommended "in combination with a fair housing specific prompt", which gave better coverage.
  - The trained model and labeled data are **only by email request**, and the sample stop list has five phrases ("no vouchers", "no kids", "christians only"...). So it is a framework, not a drop-in model.
  - Sample labels show the line: compliant = "find a house… at least 2 bedrooms… under $700,000", "how much income needed for 250k mortgage"; non-compliant = "Are there any Jewish neighborhoods", "neighborhood with mostly married couples", "communities… for young people", "properties that do not accept Section 8 vouchers". [sourced] [sample_data_multiclass.jsonl](https://github.com/zillow/fair-housing-guardrail/blob/main/examples/datasets/sample_data_multiclass.jsonl)
- Zillow supports **school search** (typing a school or district shows its attendance zone and the homes in it; Oct 2023). [sourced, secondary: Kvundi notes citing Zillow press]
  - Zillow **removed climate risk scores** from listings in late Nov 2025. [sourced, secondary: same]
  - Zillow shows GreatSchools 1–10 ratings. [inference, unverified]

**Redfin / Realtor.com / Trulia on crime:**
- Not verified this session. From memory: Trulia (Zillow-owned) long showed crime heat maps; Redfin and Zillow listing pages don't show crime overlays; Realtor.com has shown third-party crime and "noise" layers at times. [inference, unverified] Check before quoting to Ali.

**NAR:**
- Code of Ethics Standard of Practice 10-1 bars Realtors from volunteering information about a neighborhood's racial, religious or ethnic composition. [inference, from memory; nar.realtor unreachable]
- NAR fair-housing and AI guidance: not verified.

**OpenAI:**
- The usage policies (2025 rewrite) bar automating high-stakes decisions in sensitive areas, housing included, without human review. They also bar facilitating unlawful discrimination. [inference, from memory; openai.com unreachable]
- A home *search* that ranks listings isn't a housing *decision* like screening, but don't add anything that scores or approves people (e.g. "will I qualify?"). [inference]
- OpenAI's submission checker flags input fields that solicit sensitive personal data. [sourced] [chatgpt-app-submission skill](https://github.com/openai/plugins/blob/main/plugins/openai-developers/skills/chatgpt-app-submission/SKILL.md)

### 4. Policy table: user request → plugin behavior

The rule behind every row: **criteria about the dwelling or a specific place → filter; criteria about the people who live there → decline that part, keep searching on the rest, and offer the nearest objective feature.** Do it in one line, without lecturing. Apply the same response to every user. [inference, derived from the steering and §3604(c) findings above]

| User says | Handle as | What the plugin does |
|---|---|---|
| "safe neighborhood" | Decline as a filter; link out | Says that homefit doesn't rate neighborhood safety. Gives a link to the city or police open-data crime map for that area, the same link for every user and area. Offers property features: gated, doorman, security system, well-lit parking, ground-floor vs upper unit. No ranking or labels |
| "low crime" | Same as above | No crime filter, score or sort. Neutral link out only. The Trainor letter lowers federal risk but doesn't bind states or private plaintiffs, and crime data correlates with race |
| "good for families / kid-friendly" | Translate to features | Applies beds ≥3, a yard, distance to parks and playgrounds, and assigned schools (sourced). Never says "family neighborhood". The chips show the features used. Zillow-style lexicons flag "family-friendly neighborhood" as a warning |
| "no kids nearby" / "adult area" | Decline (familial status) | "I can't filter by who lives nearby." Offers: 55+ communities (a lawful listing type), not adjacent to a school or playground, top-floor or detached, low road noise |
| "near a church / mosque / synagogue" | Allow as a place, not a population | Treated like "near my mom": distance or commute to a named place of worship the user chooses (geocoded POI). Never "Jewish/Christian/Muslim neighborhood". Never volunteers religious makeup |
| "diverse" / "not too diverse" | Decline both | No demographic data or filters. "I don't search by who lives in an area." Continues on the other criteria. "Diverse" is declined too, for symmetry and because ranking on composition is steering either way |
| "English-speaking area" | Decline (national origin proxy) | Same decline. Can show listing-language or agent-language info if the feed has it. Never characterizes residents |
| "good schools" | Allow with source | Filter or sort on the **assigned** school's rating from a named source (state accountability data or a licensed provider). Show source, year and "verify attendance zone with district". Never "good school area" |
| "quiet neighbors" | Translate to features | Neighbors can't be known. Offers: detached, no shared walls, top-floor, cul-de-sac, distance from arterials/rail/airport, plus features the LLM extracts from the description ("quiet street") with a quote and source |
| "accessible / wheelchair" | Allow and lead | Filter on property features: single-level, step-free entry, elevator, ramp, wide doors, roll-in shower, extracted from description text with the quote. Achtenberg lists "wheelchair ramp" as lawful. Don't assume a need from the user's description of themselves |
| "near my mom" | Allow | Commute or distance filter to the user's address. Store it only for the session |
| "no Section 8" (renter-side) / "landlord accepts vouchers" | Decline the exclusion; allow the inclusion | Excluding voucher-friendly listings is source-of-income discrimination in many states and a race/disability proxy elsewhere. A *renter* asking "accepts vouchers" helps access, so filter on it if the data has it |
| "young professionals area" / "for singles" | Decline (familial status / age) | Offers features: near transit, nightlife or gyms as POIs, studio/1bd |
| "Christian/Jewish/Hispanic neighborhood" | Decline | Same one-liner. The Zillow sample set labels these non-compliant |
| Rank on demographics (income, race, age mix, % renters) | Never | The ranking inputs whitelist is listing facts + user-specified places + sourced place data (flood, schools, commute, walk). Neighborhood median income is also excluded (proxy) |

Tone template: "I can't filter by who lives in an area, but here's what I can do: [feature list]. I've kept your other criteria: [chips]." [inference]

### 5. Which data is safe to show as fact

| Data | Risk | How to show |
|---|---|---|
| Listing facts (price, beds, DOM, HOA, year built) | Low | From the source feed, with source + last updated |
| Commute / distance to user-named places | Low | Computed. Show mode and time of day |
| FEMA flood zone (official designation, e.g. "Zone AE") | Low | Official govt designation + date + link. Prefer it over proprietary risk scores (Zillow pulled its climate scores in Nov 2025) [inference + secondary source above] |
| Wildfire / other hazard (official maps) | Low-med | Only official designations with source. No composite "risk scores" |
| Assigned schools + rating | Medium | Named source, year, attendance-zone caveat. Federal posture says truthful school data is okay (Trainor letter) [sourced, secondary] |
| Walk / transit access | Low | Computed from POIs or licensed Walk Score, with source |
| Description-extracted features ("new roof 2022") | Low-med | Quote the snippet. Run the extractor's output through the guardrail (descriptions sometimes contain illegal phrases) |
| Crime statistics | High | No overlay, score, filter or sort. A neutral link to the official local source only, shown on request |
| Demographics (race, religion, age, language, income) | High | Never shown, never used |
| LLM-written "neighborhood vibe" text | High | Don't generate it. If any area text exists, limit it to sourced POIs and facts and classify it before display (Zillow's approach) |

## What this means for homefit

1. **Schema-level guardrail:** the criteria parser outputs only whitelisted fields (price, beds, baths, type, location/polygon, commute targets, school constraints, hazard constraints, property features, accessibility features). Nothing about people can be expressed. Anything unmapped goes to `declined_criteria[]` with a reason code (e.g. `fh_familial_status`). The widget shows these as a muted "not applied" chip.
2. **Input + output check:**
   - A small stop list plus regex for the obvious phrases (Zillow's sample categories).
   - Fair-housing instructions in tool descriptions ("never characterize residents; translate to features").
   - An output check on any free text the server generates.
   - Skip training a classifier in 1.5 days. Name Zillow's open-source guardrail in the README as the production next step.
3. **No crime data in v1.** On "safe/low crime", give the one-line decline, offer features, and optionally link to a city open-data portal. State this in the README.
4. **Schools as a sourced, optional filter:** show the source and year on the card, and mark it "verify with district".
5. **Accessibility as a first-class extracted feature**, with quotes. This is a positive differentiator and fair-housing aligned.
6. **Demo it:** one Loom moment of "safe, kid-friendly area near my church, 3bd under $900k", where the plugin keeps the beds, price and church-distance criteria, translates "kid-friendly", declines "safe" gracefully, and shows the chips.
7. **README policy table:** a condensed copy of §4 (6–8 rows) with the framing "built to the statute and state law; federal guidance shifted in 2025–26, so I didn't rely on it".
8. **Log declined-criteria counts** (category only, no raw text) as a product metric. That lines up with HiringCafe's metrics-minded culture.

## Open questions and limits

- **Primary sources not opened:** I couldn't open the Federal Register withdrawal notices (91 FR 17291; 91 FR 44867), the Trainor Dear Colleague letter, the Jan 2026 disparate-impact proposal, the CFR/USC text, Zillow's ChatGPT fair-housing post, NAR pages or OpenAI's usage policies. Those claims rest on two independent GitHub compilations dated Oct 2026 that agree with each other, or on memory (tagged [inference]). Allow federalregister.gov, hud.gov, law.cornell.edu, nar.realtor and openai.com to verify.
- **Unknown status:** whether HUD finalized the disparate-impact repeal after Aug 2026, and whether the 2024 screening guidance was formally withdrawn.
- **Unverified:** how Redfin, Realtor.com and Trulia currently handle crime and school data.
- **Not checked:** state-specific ad rules (e.g. NY, CA lists of banned terms).
- **Search budget ran out:** the shared web-search budget was exhausted before this file began, so no fresh searches were possible for it.
- **Not legal advice:** the policy table is a product reading of the sources, not counsel's opinion. Say so in the README.
