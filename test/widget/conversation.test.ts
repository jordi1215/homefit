/**
 * A scripted conversation, turn by turn, through the real HTTP MCP server and
 * the harness's MCP Apps host (AppBridge in headless Chromium).
 *
 * Widget turns are taps; the test asserts exactly what the widget sends.
 * Model turns ("Show cheaper" arrives as a chat message) are played by the
 * test: it calls search_homes with the last search's echo and the new cap,
 * as ChatGPT would, then delivers the result back into the same widget.
 *
 * Four Austin rentals at $2,500 or less with 2+ bd confirm a fenced yard, so
 * the strict ("confirmed only") re-run still offers "Compare top 3". That turn
 * runs as its own branch; the tour checklist runs on the main path.
 */
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { chromium, type Browser, type FrameLocator, type Page } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { compareOutputSchema, searchOutputSchema, type SearchOutput } from "../../src/core/schemas.js";
import { startHarness, type Harness } from "../../harness/server.js";
import { withStubTiles } from "./tiles.js";

type HostCall = { type: string; name?: string; args?: Record<string, unknown>; text?: string; role?: string; structuredContent?: unknown };

const TURN_1 = { mode: "rent", place: "Austin, TX", max_price: 2500, beds_min: 2, must_have: ["fenced_yard"] };
const CHEAPER_MESSAGE = "Show me cheaper homes in Austin, TX: same criteria, but rent up to $2,250/mo instead of $2,500/mo.";

let harness: Harness;
let browser: Browser;

beforeAll(async () => {
  harness = await startHarness({ query: TURN_1 });
  browser = withStubTiles(await chromium.launch());
});

afterAll(async () => {
  await browser?.close();
  await harness?.close();
});

async function open(): Promise<{ page: Page; widget: FrameLocator; errors: string[] }> {
  const page = await browser.newPage({ viewport: { width: 900, height: 900 } });
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(harness.url);
  const widget = page.frameLocator("#widget");
  await widget.locator("[data-card]").first().waitFor();
  return { page, widget, errors };
}

const hostCalls = (p: Page) => p.evaluate(() => (window as unknown as { __hostCalls: HostCall[] }).__hostCalls);
const of = async (p: Page, type: string) => (await hostCalls(p)).filter((c) => c.type === type);
const deliver = (p: Page, r: CallToolResult) => p.evaluate((x) => (window as unknown as { __deliver: (r: unknown) => Promise<void> }).__deliver(x), r);
const followUps = (w: FrameLocator) => w.locator("[data-testid=follow-ups] button").allInnerTexts();

/** The model's turn: run search_homes with these args over MCP and show the result in the widget. */
async function modelSearches(p: Page, args: Record<string, unknown>): Promise<SearchOutput> {
  const r = (await harness.client.callTool({ name: "search_homes", arguments: args })) as CallToolResult;
  expect(r.isError).toBeFalsy();
  await deliver(p, r);
  return searchOutputSchema.parse(r.structuredContent);
}

describe("turn 1: search_homes rent Austin, max $2,500, 2+ beds, must have a fenced yard", () => {
  it("renders six homes whose criteria echo the request, confirmed yards first", () => {
    const out = searchOutputSchema.parse(harness.toolResult.structuredContent);
    expect(out.echo).toEqual(TURN_1);
    expect(out.homes).toHaveLength(6);
    expect(out.homes.filter((h) => h.matched.some((c) => c.field === "must_have:fenced_yard" && c.status === "not_stated"))).toHaveLength(2);
    expect(out.homes.slice(0, 4).map((h) => h.matched.find((c) => c.field === "must_have:fenced_yard")?.status)).toEqual(["met", "met", "met", "met"]);
  });
});

describe("main path: turn 1 → Show cheaper → Compare top 3 → Tour-ready checklist for #1", () => {
  it("carries the criteria from turn to turn and sends exactly what the widget shows", async () => {
    const { page, widget, errors } = await open();
    const first = searchOutputSchema.parse(harness.toolResult.structuredContent);
    await expect(followUps(widget)).resolves.toEqual(["Show cheaper", "Compare top 3"]);

    // Turn 3: "Show cheaper" goes to the model as a user message.
    await widget.locator("[data-kind=cheaper]").click();
    await expect.poll(async () => (await of(page, "message")).map((m) => [m.role, m.text])).toEqual([["user", CHEAPER_MESSAGE]]);
    expect(await of(page, "callTool")).toEqual([]);

    // The model re-runs the search: same criteria, cap at 90%.
    const cheaper = await modelSearches(page, { ...first.echo, max_price: 2250 });
    expect(cheaper.echo).toEqual({ ...TURN_1, max_price: 2250 });
    await expect.poll(() => widget.locator("[data-card]").count()).toBe(cheaper.homes.length);
    expect(cheaper.homes.length).toBeGreaterThanOrEqual(3);
    for (const h of cheaper.homes) expect(h.price).toBeLessThanOrEqual(2250);
    await expect(widget.locator("[data-card]").first().getAttribute("data-card")).resolves.toBe(cheaper.homes[0]!.id);

    // Turn 4: "Compare top 3" calls compare_homes with the cheaper search's echo.
    const ids = cheaper.homes.slice(0, 3).map((h) => h.id);
    await widget.locator("[data-kind=compare-top]").click();
    await widget.locator("[data-testid=compare-homes]").waitFor();
    expect(await of(page, "callTool")).toEqual([{ type: "callTool", name: "compare_homes", args: { ids, criteria: { ...TURN_1, max_price: 2250 } } }]);
    await expect.poll(async () => (await of(page, "modelContext")).at(-1)?.structuredContent).toEqual({ compare: ids });
    const compared = compareOutputSchema.parse(
      (await harness.client.callTool({ name: "compare_homes", arguments: { ids, criteria: cheaper.echo } })).structuredContent,
    );
    expect(compared.with_criteria).toBe(true);
    await expect(widget.locator("[data-compare]").evaluateAll((els) => els.map((e) => e.getAttribute("data-compare")))).resolves.toEqual(ids);

    // Turn 5: the tour checklist for #1 goes to the model as a user message.
    await expect(widget.locator("[data-testid=compare-follow-ups] button").allInnerTexts()).resolves.toEqual(["Tour-ready checklist for #1", "Show more like #2"]);
    await widget.locator("[data-kind=tour]").click();
    await expect.poll(async () => (await of(page, "message")).map((m) => [m.role, m.text])).toEqual([
      ["user", CHEAPER_MESSAGE],
      ["user", "Make a tour-ready checklist for 204 Justin Ln (atx-rent-039): what to check in person and what to ask before applying."],
    ]);
    expect(compared.homes[0]!.id).toBe("atx-rent-039");
    expect(await of(page, "callTool")).toHaveLength(1);
    expect(errors).toEqual([]);
    await page.close();
  });
});

describe("strict branch: tap a 'yard: not stated' chip, Compare top 3, then Show cheaper", () => {
  it("re-runs confirmed-only over tools/call, offers compare on the confirmed homes, and keeps strict set through the cheaper search", async () => {
    const { page, widget, errors } = await open();

    // Turn 2: card 5 (3932 Bullard Dr #215) doesn't say whether it has a fenced yard.
    const chip = widget.locator("[data-card]").nth(4).locator('button.mtap:has(.mchip[data-field="must_have:fenced_yard"])');
    await expect(chip.innerText()).resolves.toBe("yard: not stated");
    await chip.click();
    const strict = { ...TURN_1, must_have_strict: true };
    await expect.poll(() => of(page, "callTool")).toEqual([{ type: "callTool", name: "search_homes", args: strict }]);
    await expect.poll(async () => (await of(page, "modelContext")).at(-1)?.structuredContent).toMatchObject({ criteria: strict });
    expect(await of(page, "message")).toEqual([]);
    await expect.poll(() => widget.locator("[data-testid=receipt]").innerText()).toContain("(confirmed only)");
    const strictResult = searchOutputSchema.parse((await harness.client.callTool({ name: "search_homes", arguments: strict })).structuredContent);
    expect(strictResult.homes.length).toBeGreaterThanOrEqual(3);
    // The model hears the strict result, not the turn-1 count it saw before the tap.
    expect((await of(page, "modelContext")).at(-1)?.structuredContent).toEqual({
      total_matches: strictResult.total_matches,
      shown: strictResult.homes.map((h) => h.id),
      criteria: strict,
    });
    await expect(widget.locator("[data-card]").count()).resolves.toBe(strictResult.homes.length);
    await expect(widget.locator(".mchip.not_stated").count()).resolves.toBe(0);
    // Enough confirmed homes to compare, so no relaxation.
    await expect(followUps(widget)).resolves.toEqual(["Show cheaper", "Compare top 3"]);

    // Turn 3: "Compare top 3" calls compare_homes with the strict search's echo.
    const ids = strictResult.homes.slice(0, 3).map((h) => h.id);
    await widget.locator("[data-kind=compare-top]").click();
    await widget.locator("[data-testid=compare-homes]").waitFor();
    expect(await of(page, "callTool")).toEqual([
      { type: "callTool", name: "search_homes", args: strict },
      { type: "callTool", name: "compare_homes", args: { ids, criteria: strict } },
    ]);
    await expect.poll(async () => (await of(page, "modelContext")).at(-1)?.structuredContent).toEqual({ compare: ids });
    await expect(widget.locator("[data-compare]").evaluateAll((els) => els.map((e) => e.getAttribute("data-compare")))).resolves.toEqual(ids);

    // Turn 4: back to the strict results; "Show cheaper" sends the same message, and the model keeps strict on.
    await widget.locator("[data-act=back]").click();
    await widget.locator("[data-kind=cheaper]").click();
    await expect.poll(async () => (await of(page, "message")).map((m) => m.text)).toEqual([CHEAPER_MESSAGE]);
    const cheaper = await modelSearches(page, { ...strictResult.echo, max_price: 2250 });
    expect(cheaper.echo).toEqual({ ...strict, max_price: 2250 });
    await expect.poll(() => widget.locator(".sub").first().innerText()).toMatch(/^3 matches/);
    await expect(widget.locator("[data-testid=receipt]").innerText()).resolves.toContain("(confirmed only)");
    expect(cheaper.homes.map((h) => h.id)).toEqual(["atx-rent-039", "atx-rent-033", "atx-rent-037"]);
    await expect(followUps(widget)).resolves.toEqual(["Show cheaper", "Compare top 3"]);
    expect(errors).toEqual([]);
    await page.close();
  });
});
