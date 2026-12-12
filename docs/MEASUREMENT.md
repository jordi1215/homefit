# What homefit logs, and what I'd measure from it

Every tool call writes one JSON line to stdout, which Vercel captures. This file lists each field, the metrics built on them, and what is deliberately left out. The README summarizes it in a paragraph.

A search looks like this:

```json
{"event":"tool_call","tool":"search_homes","ok":true,"duration_ms":15.5,"mode":"rent","metro":"austin",
 "filters":["max_price","beds_min","must_have","nice_to_have","pets","other_requests"],
 "must_have":["in_unit_laundry"],"nice_to_have":["fenced_yard"],
 "shown":6,"total_matches":10,"zero_result":false,
 "near_misses":0,"single_changes":false,"relaxation":false,"nearby":false,
 "receipts":{"applied":7,"approximated":0,"unverified":0,"declined":0,"unsupported":1}}
```

## The fields

| Field | What it is for |
|---|---|
| `tool`, `ok`, `error_kind` | Which tool ran and whether it answered. `error_kind` is one of `place_not_covered`, `not_found`, `bad_ids`, `unhandled`. |
| `duration_ms` | Latency of the handler itself. |
| `mode`, `metro` | Rent against buy, and which covered area. `metro` is `austin`, `sf_peninsula`, `south_bay` or `unresolved`. |
| `filters` | Which filter categories the model set, by field name, in schema order. |
| `must_have`, `nice_to_have` | The tags asked for, from the fixed tag enum. Says which features people actually want. |
| `shown`, `total_matches`, `zero_result` | How many homes matched and how many the widget got. |
| `near_misses`, `single_changes`, `relaxation`, `nearby` | Which recovery paths a thin result offered. |
| `receipts` | The receipt's lines counted by their own status: `applied`, `approximated`, `unverified`, `declined`, `unsupported`. |
| `id_count`, `found`, `not_found` | `get_home` and `compare_homes`: how many ids came in and how many resolved. Bad ids mean the model is inventing them or losing the last result. |
| `with_criteria` | `compare_homes`: whether the model carried the search criteria over, which is what makes the verdicts honest. |
| `state` | `estimate_monthly_cost`: the two-letter state, which picks the tax and insurance rates. |

## The metrics, in the order I'd act on them

- **Tool success rate.** `ok` over all lines, per tool. A rising `place_not_covered` rate says the coverage claim in the tool description is not landing.
- **Latency.** p50 and p95 of `duration_ms`, per tool.
- **Zero-result rate.** `zero_result` over search lines, split by `metro` and `mode`. This is the number that says whether the catalog or the filters are wrong.
- **Near-miss recovery rate.** How often a `zero_result` search is followed by a search that finds homes. The fallback fields say what was offered, so a low recovery rate with `relaxation: true` means the suggestion was offered and ignored, which is a copy problem, not a data problem.
- **Refinement rate.** `exclude_ids` in `filters` marks a "show me others" refinement outright. Other refinements read as repeated search lines with the same `mode` and `metro` and a changed `filters` set. A conversation id would make this exact, and the server deliberately does not receive one.
- **Compare rate.** `compare_homes` lines over search lines, and `with_criteria` within them.
- **Criteria declined rate.** `receipts.declined` over search lines. This is the fair-housing signal. It counts how often someone asks for something the server refuses to filter on, so I can tell whether the refusal text is doing its job.
- **Approximated and not-stated rates.** `receipts.approximated` and `receipts.unverified` are the backlog of what users ask that the data cannot confirm yet. `unsupported` is the same for asks that fit no field at all. Those three counts decide which field to add next.

Clicks through to a listing cannot be measured yet, because the demo cards have no outbound link to click. Real listings would carry a source URL, and the click would be the one event worth adding.

## Latency

`07-judging.md` §5 criterion 5 asks for "fast responses (p50 under 3 s for search)". `npm run bench` measures the part of that budget this server controls: 20 rounds of all 25 query-bank searches, then `get_home`, `compare_homes` and `estimate_monthly_cost` on what a seed search returned, driven through the SDK's own client over an in-memory transport. Every call pays for JSON-RPC framing, zod input validation, the handler and output-schema validation, which is the work a deployed request does. `npm run bench -- 100` runs 100 rounds.

Median of 5 runs, range across those runs, on one 4-core cloud machine:

| Tool | Calls a run | p50 | p95 |
|---|---|---|---|
| `search_homes` | 500 | 0.68 ms (0.61 to 0.73) | 1.19 ms (1.06 to 1.41) |
| `get_home` | 20 | 0.46 ms (0.41 to 0.48) | 0.87 ms (0.70 to 1.28) |
| `compare_homes` | 20 | 0.56 ms (0.54 to 0.67) | 1.56 ms (0.96 to 1.63) |
| `estimate_monthly_cost` | 20 | 0.41 ms (0.38 to 0.45) | 0.62 ms (0.51 to 0.72) |
| a fresh server and transport, which every stateless request builds before any tool runs | 20 | 0.66 ms (0.61 to 0.68) | 1.26 ms (1.06 to 1.28) |

**What this is not.** It excludes HTTP, TLS, the internet and Vercel's cold start, so it is not the number criterion 5 asks about: it is an upper bound on the server's own compute, about 0.04% of a 3 s p50 budget. The end-to-end number needs a run against the deployment from a ChatGPT client, which no session here can reach. `duration_ms` in the log lines is the same handler time measured one layer in, without the framing and the schema checks.

**Why it is not faster, and why that is fine.** A `node --cpu-prof` run, not one of the five reported, puts the identifiable cost in two places: resolving the place string (`normalizePlace` and the word-boundary `mentions` test, which rebuild the gazetteer's name list and a regex per call, and which run twice per search because telemetry resolves the place again for the `metro` field) and zod validating the arguments and the output, with garbage collection at about 6% of the process. Nothing else stands out. Per-query p50s over 60 calls each span 0.27 ms ("Land contract homes": 3 matches in Pflugerville and one unsupported ask, so there is little to rank) to 0.73 ms, so no bank query is an outlier either, and the worst single call in a run, about 2.5 ms, falls on a query that sits mid-pack by p50, which makes the tail noise in the process rather than a slow query. Caching the gazetteer or resolving the place once would cut the biggest share, and at 1 ms p95 it would buy nothing a user could feel, so it is not done.

The bench counts the calls that answered and the calls that came back as errors, and prints both, because a benchmark whose calls quietly failed would time the error path instead of the work.

## What is left out

Nothing in the conversation beyond the structured tool input reaches this server, so there is nothing else it could log. The line never carries the `place` string as typed, the `other_requests` text, an address, a listing id, a header, an IP or any user identifier. `src/server/telemetry.ts` holds that rule in one place, and `test/unit/telemetry.test.ts` fails if a distinctive string from the input ever reaches a line.

These fields match what HiringCafe's privacy policy and connector docs say its own ChatGPT app records, as far as search results quoting those pages show: tool success, result counts and the filter categories used, never the raw prompt. Those pages could not be fetched directly, so the claim rests on search snippets of them (see [`../notes/research/07-judging.md`](../notes/research/07-judging.md)).

## State of it

The lines sit in Vercel's log view. Nothing aggregates them, nothing ships them to a dashboard, and there is no alerting, so every metric here is one query away rather than one chart away. `duration_ms` is the handler's own time, so it misses Vercel's cold start.
