# homefit

A ChatGPT app (an MCP Apps server, the standard OpenAI Apps/Plugins build on) that finds homes to rent or buy and accounts for every criterion you give it. Each search returns a receipt that marks each ask as applied, approximated, not checked, or declined. Each card says why the home fits and what to watch out for.

> **Demo data.** v1 runs on 120 synthetic listings in Austin, TX and the SF Peninsula, CA. They are not real homes and not for sale or rent. Every card and every tool response says so. No keyless US listings API exists, and this build uses no keys or sign-ups. A licensed feed plugs in behind the `ListingSource` interface in [`src/data/source.ts`](src/data/source.ts). Flood zones come from a demo table, not a FEMA check.

![Results at phone width](docs/screens/results-390.png)

## Quick start

Needs Node 22 or later.

```bash
npm install
```

```bash
npm run dev
```

The MCP server listens at `http://127.0.0.1:3000/mcp` (stateless Streamable HTTP, POST only). Set `PORT` to change the port.

### Try it in MCP Inspector

With `npm run dev` running, in a second terminal:

```bash
npx @modelcontextprotocol/inspector
```

In the Inspector UI, pick transport **Streamable HTTP**, URL `http://127.0.0.1:3000/mcp`, then Connect. Under Tools, run `search_homes` with, for example:

```json
{ "mode": "rent", "place": "Austin, TX", "max_price": 2600, "beds_min": 2, "pets": ["dog"],
  "must_have": ["in_unit_laundry"], "other_requests": ["safe neighborhood", "lots of natural light"] }
```

Read `structuredContent` for the receipt (`criteria`) and the cards (`homes`). Under Resources, `ui://homefit/app.html` is the widget (`text/html;profile=mcp-app`).

The CLI mode works without a browser:

```bash
npx @modelcontextprotocol/inspector --cli http://127.0.0.1:3000/mcp --transport http --method tools/list
```

### See the widget

```bash
npm run harness
```

Open `http://127.0.0.1:4000/`. The harness is a small MCP Apps host. It loads the widget in a sandboxed iframe, connects to it with the official ext-apps `AppBridge`, and delivers a real `search_homes` result. It also forwards the widget's `tools/call` to the real server, so View, Compare and Map view all work. `http://127.0.0.1:4000/legacy` runs the same widget against a mock `window.openai`, to show the legacy fallback.

## Tests

```bash
npm test
```

This builds the widget, typechecks, then runs:

| Level | Where | What |
|---|---|---|
| Unit | `test/unit` | Filters and ranking, the receipt, relaxation, place resolution, the fair-housing lexicon (15 declined, 15 allowed), monthly cost to the cent, the 28-query bank from `notes/research/04-user-needs.md`, and checks that the committed data and widget match their generators. |
| Integration | `test/integration` | Starts the HTTP server on a random port and calls every tool and the widget resource with the SDK's real MCP client. |
| Widget | `test/widget` | Headless Chromium renders the widget in the harness's MCP Apps host. It checks the `ui/initialize` handshake, inline first render, six cards, receipt chips, watch-outs, demo label, detail through `tools/call`, `ui/update-model-context`, compare through `ui/message`, the fullscreen pin map, frame sizing, the `window.openai` fallback, and no console errors. It writes the screenshots in `docs/screens/`. |

## What's in it

| Tool | Does | Widget |
|---|---|---|
| `search_homes` | Filters, ranks and explains. Returns the receipt, up to 10 cards (default 6), the count of stale listings hidden, and one suggested relaxation when fewer than 3 match. | Results view |
| `get_home` | One home: itemized monthly cost and every check with source and date. | Detail view |
| `compare_homes` | 2 to 4 homes side by side, and what each gives up against the best. | Compare view |
| `estimate_monthly_cost` | Principal and interest, tax, insurance, PMI and HOA, with assumptions. | Text only |

All four are read-only (`readOnlyHint: true`, `destructiveHint: false`, `openWorldHint: false`). There is no server-side LLM, database or key. ChatGPT turns the request into the tool input, and the server applies it with plain code.

Layout:

- `src/core`: search, receipt, ranking, places, fair-housing lexicon, monthly cost, input and output schemas.
- `src/data`: the place gazetteer and the `ListingSource` seam. `data/demo-listings.json` is built by `npm run data:generate` (fixed seed).
- `src/server`: the MCP server (`mcp.ts`), the stateless HTTP handler (`http.ts`) and the local server (`dev.ts`).
- `src/widget/main.ts` and `src/widget/app.html`: the widget, on the ext-apps `App` client with `window.openai` as a legacy fallback. `npm run widget:build` bundles them with esbuild into `src/widget/html.ts`, which the server serves.
- `harness/`: the local MCP Apps host used by `npm run harness` and the widget tests.
- `api/mcp.ts` and `vercel.json`: the Vercel Function entry; `/mcp` rewrites to it.

## Live server

Deployed on Vercel Hobby (free tier): `https://homefit-theta.vercel.app/mcp`. Add it in ChatGPT as a connector (Settings → Apps & Connectors, developer mode). Other deployment URLs sit behind Vercel Authentication; use this one.

## Not done yet

- Not run inside ChatGPT yet.
- `preferredDisplayMode: "inline"` is set on the resource, but where ChatGPT reads it is unverified.
- Commute times are straight-line distance times a road factor, not routing. Flood zones are demo values.

See [`docs/DESIGN.md`](docs/DESIGN.md) for the full design and what was cut on purpose, and [`CHANGELOG.md`](CHANGELOG.md) for what each pass built.
