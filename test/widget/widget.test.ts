/**
 * Renders the widget in headless Chromium inside the local harness, with a
 * mocked window.openai fed by a real search_homes result.
 */
import { mkdirSync } from "node:fs";
import { chromium, type Browser, type Page } from "playwright";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { startHarness, type Harness } from "../../harness/server.js";

type HostCall = { type: string; name?: string; args?: Record<string, unknown>; prompt?: string; mode?: string };

let harness: Harness;
let browser: Browser;
let page: Page;
let consoleErrors: string[];

const SCREENS = new URL("../../docs/screens/", import.meta.url);
const hostCalls = () => page.evaluate(() => (window as unknown as { __hostCalls: HostCall[] }).__hostCalls);

beforeAll(async () => {
  mkdirSync(SCREENS, { recursive: true });
  harness = await startHarness();
  browser = await chromium.launch();
});

afterAll(async () => {
  await browser?.close();
  await harness?.close();
});

beforeEach(async () => {
  page = await browser.newPage({ viewport: { width: 900, height: 900 } });
  consoleErrors = [];
  page.on("console", (m) => m.type() === "error" && consoleErrors.push(m.text()));
  page.on("pageerror", (e) => consoleErrors.push(e.message));
  await page.goto(harness.url);
  await page.locator("[data-card]").first().waitFor();
});

describe("results view", () => {
  it("shows six cards, the receipt chips, a watch-out and the demo label", async () => {
    await expect(page.locator("[data-card]").count()).resolves.toBe(6);
    const chips = page.locator("[data-testid=receipt] .chip");
    await expect(chips.count()).resolves.toBeGreaterThanOrEqual(8);
    await expect(page.locator(".chip.declined").innerText()).resolves.toBe("safe neighborhood");
    await expect(page.locator(".chip.unsupported").innerText()).resolves.toBe("lots of natural light");
    await expect(page.locator("[data-testid=watch-out]").count()).resolves.toBeGreaterThanOrEqual(1);
    await expect(page.locator("[data-testid=demo-label]").innerText()).resolves.toBe("Demo data, not for sale");
    // Every card carries the demo label too.
    for (const text of await page.locator("[data-card] .meta").allInnerTexts()) expect(text).toContain("Demo data, not for sale");
    expect(consoleErrors).toEqual([]);
  });

  it("shows a chip's note when tapped", async () => {
    await page.locator(".chip.declined").click();
    await expect(page.locator("[data-testid=chip-note]").innerText()).resolves.toMatch(/I don't filter on who lives nearby/);
  });

  it("opens the detail view through callTool(get_home), then goes back", async () => {
    const firstId = await page.locator("[data-card]").first().getAttribute("data-card");
    await page.locator("[data-view]").first().click();
    await page.locator("[data-testid=checks]").waitFor();
    const calls = await hostCalls();
    expect(calls).toContainEqual({ type: "callTool", name: "get_home", args: { id: firstId } });
    expect(calls).toContainEqual({ type: "widgetState", state: { open_home: firstId } });
    await expect(page.locator("text=Monthly cost").count()).resolves.toBe(1);
    await page.screenshot({ path: new URL("detail-900.png", SCREENS).pathname, fullPage: true });
    await page.locator("[data-act=back]").click();
    await expect(page.locator("[data-card]").count()).resolves.toBe(6);
    expect(consoleErrors).toEqual([]);
  });

  it("sends a follow-up message to compare two selected homes", async () => {
    const compare = page.locator("[data-act=compare]");
    await expect(compare.isDisabled()).resolves.toBe(true);
    const ids = await page.locator("[data-pick]").evaluateAll((els) => els.slice(0, 2).map((e) => e.getAttribute("data-pick")));
    await page.locator("[data-pick]").nth(0).check();
    await page.locator("[data-pick]").nth(1).check();
    await compare.click();
    const followUps = (await hostCalls()).filter((c) => c.type === "followUp");
    expect(followUps).toHaveLength(1);
    expect(followUps[0]!.prompt).toContain(ids[0]);
    expect(followUps[0]!.prompt).toContain(ids[1]);
  });

  it("expands to fullscreen with a pin map of six pins", async () => {
    await page.locator("[data-act=fullscreen]").click();
    await page.locator("[data-testid=map]").waitFor();
    expect(await hostCalls()).toContainEqual({ type: "displayMode", mode: "fullscreen" });
    await expect(page.locator("[data-pin]").count()).resolves.toBe(6);
    await page.locator("[data-pin]").first().click();
    const pinId = await page.locator("[data-pin]").first().getAttribute("data-pin");
    await expect(page.locator(`[data-card="${pinId}"]`).getAttribute("class")).resolves.toContain("hl");
    await page.setViewportSize({ width: 1200, height: 800 });
    await page.screenshot({ path: new URL("fullscreen-1200.png", SCREENS).pathname });
    expect(consoleErrors).toEqual([]);
  });

  it("renders the compare view when the host delivers a compare_homes result", async () => {
    const ids = (harness.toolOutput.homes as { id: string }[]).slice(0, 3).map((h) => h.id);
    const r = await harness.client.callTool({ name: "compare_homes", arguments: { ids, commute_to: "UT Austin" } });
    await page.evaluate((out) => (window as unknown as { __setGlobals: (g: unknown) => void }).__setGlobals({ toolOutput: out }), r.structuredContent);
    await page.locator("[data-testid=compare]").waitFor();
    await expect(page.locator("[data-testid=compare] thead th").count()).resolves.toBe(4);
    await expect(page.locator("text=What you give up").count()).resolves.toBe(1);
    await page.screenshot({ path: new URL("compare-900.png", SCREENS).pathname, fullPage: true });
    expect(consoleErrors).toEqual([]);
  });
});

describe("screenshots", () => {
  it.each([390, 900])("results at %d px wide", async (width) => {
    const p = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 2 });
    await p.goto(harness.url);
    await p.locator("[data-card]").first().waitFor();
    if (width <= 480) {
      // One column on phones, and touch targets of at least 44 px.
      const xs = await p.locator("[data-card]").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().x));
      expect(new Set(xs).size).toBe(1);
      const heights = await p.locator("[data-card] button").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
      for (const h of heights) expect(h).toBeGreaterThanOrEqual(44);
    }
    await p.screenshot({ path: new URL(`results-${width}.png`, SCREENS).pathname, fullPage: true });
    await p.close();
  });
});
