/**
 * Renders the widget in headless Chromium.
 *
 * The main suite runs it the way an MCP Apps host does: in a sandboxed iframe,
 * connected over postMessage to the official AppBridge, fed a real
 * search_homes result. The last suite checks the legacy window.openai
 * fallback with no MCP Apps host present.
 */
import { mkdirSync } from "node:fs";
import { chromium, type Browser, type FrameLocator, type Page } from "playwright";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { SearchOutput } from "../../src/core/schemas.js";
import { startHarness, type Harness } from "../../harness/server.js";

type HostCall = { type: string; name?: string; args?: Record<string, unknown>; text?: string; role?: string; mode?: string; structuredContent?: unknown; state?: unknown };

let harness: Harness;
let browser: Browser;
let page: Page;
let widget: FrameLocator;
let consoleErrors: string[];

const SCREENS = new URL("../../docs/screens/", import.meta.url);
const hostCalls = (p: Page = page) => p.evaluate(() => (window as unknown as { __hostCalls: HostCall[] }).__hostCalls);
const messages = async (p: Page = page) => (await hostCalls(p)).filter((c) => c.type === "message");
/** The tappable chip on card `card` whose field is `field`. */
const chipButton = (w: FrameLocator | Page, card: number, field: string) =>
  w.locator("[data-card]").nth(card).locator(`button.mtap:has(.mchip[data-field="${field}"])`);

function trackErrors(p: Page) {
  consoleErrors = [];
  p.on("console", (m) => m.type() === "error" && consoleErrors.push(m.text()));
  p.on("pageerror", (e) => consoleErrors.push(e.message));
}

async function openHost(width = 900, scale = 1): Promise<Page> {
  const p = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: scale });
  trackErrors(p);
  await p.goto(harness.url);
  await p.frameLocator("#widget").locator("[data-card]").first().waitFor();
  return p;
}

beforeAll(async () => {
  mkdirSync(SCREENS, { recursive: true });
  harness = await startHarness();
  browser = await chromium.launch();
});

afterAll(async () => {
  await browser?.close();
  await harness?.close();
});

describe("in an MCP Apps host (AppBridge over postMessage)", () => {
  beforeEach(async () => {
    page = await openHost();
    widget = page.frameLocator("#widget");
  });

  it("completes the ui/initialize handshake and renders the delivered tool result", async () => {
    expect((await hostCalls()).map((c) => c.type)).toContain("initialized");
    await expect(widget.locator("body").getAttribute("data-bridge")).resolves.toBe("mcp-apps");
    await expect(widget.locator("[data-card]").count()).resolves.toBe(6);
  });

  it("opens inline: no map until fullscreen is requested", async () => {
    await expect(widget.locator("[data-testid=map]").count()).resolves.toBe(0);
    await expect(widget.locator("[data-act=fullscreen]").count()).resolves.toBe(1);
    expect((await hostCalls()).some((c) => c.type === "displayMode")).toBe(false);
  });

  it("shows six cards, the receipt chips, a watch-out and the demo label", async () => {
    const chips = widget.locator("[data-testid=receipt] .chip");
    await expect(chips.count()).resolves.toBeGreaterThanOrEqual(8);
    await expect(widget.locator(".chip.declined").innerText()).resolves.toBe("safe neighborhood");
    await expect(widget.locator(".chip.unsupported").innerText()).resolves.toBe("lots of natural light");
    await expect(widget.locator("[data-testid=watch-out]").count()).resolves.toBeGreaterThanOrEqual(1);
    await expect(widget.locator("[data-testid=demo-label]").innerText()).resolves.toBe("Demo data, not for sale");
    for (const text of await widget.locator("[data-card] .meta").allInnerTexts()) expect(text).toContain("Demo data, not for sale");
    expect(consoleErrors).toEqual([]);
  });

  it("shows 2-4 short why-matched chips per card, from the server's match data", async () => {
    const homes = (harness.toolResult.structuredContent as SearchOutput).homes;
    const cards = widget.locator("[data-card]");
    for (const [i, home] of homes.entries()) {
      const chips = cards.nth(i).locator("[data-testid=why-chips] .mchip");
      const texts = await chips.allInnerTexts();
      expect(texts.length).toBeGreaterThanOrEqual(2);
      expect(texts.length).toBeLessThanOrEqual(4);
      expect(texts).toEqual(home.matched.map((c) => (c.status === "met" ? `${c.label} ✓` : c.label)));
      for (const t of texts) expect(t.length, t).toBeLessThanOrEqual(22);
    }
    // Price vs cap and beds come first on this search.
    await expect(cards.first().locator(".mchip").nth(0).innerText()).resolves.toMatch(/^\$[\d,]+ ≤ \$2,600 ✓$/);
    await expect(cards.first().locator(".mchip").nth(1).innerText()).resolves.toMatch(/^\d bd ✓$/);
  });

  it("shows criteria a listing doesn't state as muted 'not stated' chips with no check", async () => {
    const notStated = widget.locator(".mchip.not_stated");
    await expect(notStated.count()).resolves.toBeGreaterThanOrEqual(1);
    for (const t of await notStated.allInnerTexts()) expect(t).toMatch(/^[a-zA-Z ]+: not stated$/);
    const style = (sel: string) => widget.locator(sel).first().evaluate((el) => ({ color: getComputedStyle(el).color, font: getComputedStyle(el).fontStyle }));
    const [muted, met] = [await style(".mchip.not_stated"), await style(".mchip.met")];
    expect(muted.color).not.toBe(met.color);
    expect(muted.font).toBe("italic");
  });

  it("offers follow-ups built from this search: cheaper and compare top 3, no drop when none is suggested", async () => {
    const buttons = widget.locator("[data-testid=follow-ups] button");
    await expect(buttons.allInnerTexts()).resolves.toEqual(["Show cheaper", "Compare top 3"]);
    await widget.locator("[data-kind=cheaper]").click();
    await widget.locator("[data-kind=compare-top]").click();
    await expect.poll(async () => (await hostCalls()).filter((c) => c.type === "message").length).toBe(2);
    const [cheaper, compare] = (await hostCalls()).filter((c) => c.type === "message");
    expect(cheaper!.role).toBe("user");
    // 90% of the $2,600 cap, rounded down to $50.
    expect(cheaper!.text).toBe("Show me cheaper homes in Austin, TX: same criteria, but rent up to $2,300/mo instead of $2,600/mo.");
    const top3 = (harness.toolResult.structuredContent as SearchOutput).homes.slice(0, 3);
    expect(compare!.text).toBe(`Compare the top 3 homes: ${top3.map((h) => `${h.address} (${h.id})`).join(", ")}.`);
  });

  it("asks about the home when a 'not stated' chip is tapped", async () => {
    // Card 1 (1030 Sunrise Rd) doesn't say whether dogs are allowed.
    const chip = chipButton(widget, 0, "pets:dog");
    await expect(chip.innerText()).resolves.toBe("dogs: not stated");
    await expect(chip.getAttribute("aria-label")).resolves.toBe("dogs: not stated. Ask whether 1030 Sunrise Rd confirms it");
    await chip.click();
    await expect.poll(async () => (await messages()).map((m) => [m.role, m.text])).toEqual([
      ["user", "Does 1030 Sunrise Rd confirm that dogs are allowed? If not, only show homes that confirm it."],
    ]);
  });

  it("tightens the price cap to 90% when the met price chip is tapped", async () => {
    await chipButton(widget, 0, "max_price").click();
    await expect.poll(async () => (await messages()).map((m) => m.text)).toEqual(["Show homes in Austin, TX under $2,300/mo, same criteria otherwise."]);
  });

  it("asks for one more bedroom than the minimum when the met beds chip is tapped, from the keyboard", async () => {
    const chip = chipButton(widget, 0, "beds_min");
    await expect(chip.getAttribute("aria-label")).resolves.toBe("2 bd ✓. Show homes with 3+ bedrooms");
    await chip.focus();
    await expect(chip.evaluate((el) => el === document.activeElement)).resolves.toBe(true);
    await page.keyboard.press("Enter");
    await expect.poll(async () => (await messages()).map((m) => m.text)).toEqual(["Show homes in Austin, TX with 3+ bedrooms, same criteria otherwise."]);
  });

  it("keeps the chip look on tappable chips and leaves met chips with no follow-up as plain text", async () => {
    const met = widget.locator("[data-card]").first().locator(".mchip.met").first();
    const look = await met.evaluate((el) => ({ bg: getComputedStyle(el).backgroundColor, h: el.getBoundingClientRect().height }));
    const button = await widget.locator("button.mtap").first().evaluate((el) => ({ bg: getComputedStyle(el).backgroundColor, border: getComputedStyle(el).borderTopWidth }));
    expect(look.h).toBe(20);
    expect(button).toEqual({ bg: "rgba(0, 0, 0, 0)", border: "0px" });
    // A met must-have ("In-unit laundry ✓") has no follow-up.
    await expect(widget.locator("[data-card]").first().locator('.mchip[data-field="must_have:in_unit_laundry"]').evaluate((el) => el.closest("button"))).resolves.toBeNull();
  });

  it("shows a 'not stated' gap once per card: as the chip, not again as the watch-out line", async () => {
    const homes = (harness.toolResult.structuredContent as SearchOutput).homes;
    // The server's first watch-out repeats a chip on at least one card, so this checks something.
    expect(homes.some((h) => h.matched.some((c) => c.status === "not_stated" && h.watch_out[0]?.endsWith("not stated in the listing")))).toBe(true);
    const cards = widget.locator("[data-card]");
    for (const [i, home] of homes.entries()) {
      const text = (await cards.nth(i).innerText()).toLowerCase();
      for (const c of home.matched.filter((x) => x.status === "not_stated")) {
        const noun = c.label.replace(": not stated", "").toLowerCase();
        const mentions = text.split("\n").filter((line) => line.includes(noun) && line.includes("not stated"));
        expect(mentions, `${home.address}: ${noun}`).toEqual([c.label.toLowerCase()]);
      }
    }
    // 1030 Sunrise Rd's only watch-out was the dog gap, so it shows none; 2191 Bullard Dr moves on to its next one.
    await expect(cards.nth(0).locator("[data-testid=watch-out]").count()).resolves.toBe(0);
    await expect(cards.nth(2).locator("[data-testid=watch-out]").innerText()).resolves.toBe("No fenced yard");
  });

  it("shows a chip's note when tapped", async () => {
    await widget.locator(".chip.declined").click();
    await expect(widget.locator("[data-testid=chip-note]").innerText()).resolves.toMatch(/I don't filter on who lives nearby/);
  });

  it("opens the detail view through tools/call get_home and tells the model which home is open", async () => {
    const firstId = await widget.locator("[data-card]").first().getAttribute("data-card");
    await widget.locator("[data-view]").first().click();
    await widget.locator("[data-testid=checks]").waitFor();
    const calls = await hostCalls();
    expect(calls).toContainEqual({ type: "callTool", name: "get_home", args: { id: firstId } });
    const ctx = calls.find((c) => c.type === "modelContext");
    expect(ctx?.structuredContent).toEqual({ open_home: firstId });
    await expect(widget.locator("text=Monthly cost").count()).resolves.toBe(1);
    await page.screenshot({ path: new URL("detail-900.png", SCREENS).pathname, fullPage: true });
    await widget.locator("[data-act=back]").click();
    await expect(widget.locator("[data-card]").count()).resolves.toBe(6);
    await expect
      .poll(async () => (await hostCalls()).filter((c) => c.type === "modelContext").at(-1)?.structuredContent)
      .toEqual({ open_home: null });
    expect(consoleErrors).toEqual([]);
  });

  it("sends a ui/message to compare two selected homes", async () => {
    const compare = widget.locator("[data-act=compare]");
    await expect(compare.isDisabled()).resolves.toBe(true);
    const ids = await widget.locator("[data-pick]").evaluateAll((els) => els.slice(0, 2).map((e) => e.getAttribute("data-pick")));
    await widget.locator("[data-pick]").nth(0).check();
    await widget.locator("[data-pick]").nth(1).check();
    await compare.click();
    await expect.poll(async () => (await hostCalls()).filter((c) => c.type === "message").length).toBe(1);
    const msg = (await hostCalls()).find((c) => c.type === "message")!;
    expect(msg.role).toBe("user");
    expect(msg.text).toContain(ids[0]);
    expect(msg.text).toContain(ids[1]);
  });

  it("requests fullscreen and shows a pin map of six pins", async () => {
    await page.setViewportSize({ width: 1200, height: 800 });
    await widget.locator("[data-act=fullscreen]").click();
    await widget.locator("[data-testid=map]").waitFor();
    expect(await hostCalls()).toContainEqual({ type: "displayMode", mode: "fullscreen" });
    await expect(widget.locator("[data-pin]").count()).resolves.toBe(6);
    await widget.locator("[data-pin]").first().click();
    const pinId = await widget.locator("[data-pin]").first().getAttribute("data-pin");
    await expect(widget.locator(`[data-card="${pinId}"]`).getAttribute("class")).resolves.toContain("hl");
    // The action bar stays on screen in fullscreen.
    const bar = await widget.locator(".bar").boundingBox();
    expect(bar!.y + bar!.height).toBeLessThanOrEqual(800);
    await page.screenshot({ path: new URL("fullscreen-1200.png", SCREENS).pathname });
    expect(consoleErrors).toEqual([]);
  });

  it("gives every pin its own spot on the fullscreen map, and each one is clickable", async () => {
    await page.setViewportSize({ width: 1200, height: 800 });
    await widget.locator("[data-act=fullscreen]").click();
    await widget.locator("[data-testid=map]").waitFor();
    const pins = await widget.locator("[data-pin]").evaluateAll((els) =>
      els.map((el) => {
        const r = el.querySelector("rect")!.getBoundingClientRect();
        const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest("[data-pin]");
        return { id: el.getAttribute("data-pin"), at: el.getAttribute("transform"), r: { x: r.x, y: r.y, w: r.width, h: r.height }, topId: hit?.getAttribute("data-pin") };
      }),
    );
    expect(pins).toHaveLength(6);
    expect(new Set(pins.map((p) => p.at)).size).toBe(pins.length);
    for (const [i, a] of pins.entries()) {
      for (const b of pins.slice(i + 1)) {
        const apart = a.r.x + a.r.w <= b.r.x || b.r.x + b.r.w <= a.r.x || a.r.y + a.r.h <= b.r.y || b.r.y + b.r.h <= a.r.y;
        expect(apart, `${a.id} overlaps ${b.id}`).toBe(true);
      }
      // Nothing covers the middle of the pin, so a tap lands on it.
      expect(a.topId).toBe(a.id);
    }
    expect(consoleErrors).toEqual([]);
  });

  it("renders the compare view when the host delivers a compare_homes result", async () => {
    const homes = (harness.toolResult.structuredContent as { homes: { id: string }[] }).homes;
    const r = await harness.client.callTool({ name: "compare_homes", arguments: { ids: homes.slice(0, 3).map((h) => h.id), commute_to: "UT Austin" } });
    await page.evaluate((res) => (window as unknown as { __deliver: (x: unknown) => Promise<void> }).__deliver(res), r);
    await widget.locator("[data-testid=compare]").waitFor();
    await expect(widget.locator("[data-testid=compare] thead th").count()).resolves.toBe(4);
    await expect(widget.locator("text=What you give up").count()).resolves.toBe(1);
    await page.screenshot({ path: new URL("compare-900.png", SCREENS).pathname, fullPage: true });
    expect(consoleErrors).toEqual([]);
  });
});

describe("follow-ups on a narrow search (1 result, a filter to drop)", () => {
  let narrow: Harness;
  beforeAll(async () => {
    narrow = await startHarness({ query: { mode: "rent", place: "Zilker", max_price: 2200, beds_min: 2, must_have: ["garage"] } });
  });
  afterAll(async () => narrow?.close());

  it("offers to drop the suggested filter and hides compare", async () => {
    const out = narrow.toolResult.structuredContent as SearchOutput;
    expect(out.homes).toHaveLength(1);
    expect(out.relaxation?.drop).toBe("2+ beds");
    const p = await browser.newPage({ viewport: { width: 900, height: 900 } });
    trackErrors(p);
    await p.goto(narrow.url);
    const w = p.frameLocator("#widget");
    await w.locator("[data-card]").first().waitFor();
    await expect(w.locator("[data-testid=follow-ups] button").allInnerTexts()).resolves.toEqual(["Show cheaper", "Drop the “2+ beds” filter"]);
    await expect(w.locator("[data-kind=compare-top]").count()).resolves.toBe(0);
    await w.locator("[data-kind=drop]").click();
    await expect.poll(async () => (await hostCalls(p)).find((c) => c.type === "message")?.text).toBe(
      `Search again in ${out.place_label} without the “2+ beds” filter and keep everything else. That should add ${out.relaxation!.adds} home${out.relaxation!.adds === 1 ? "" : "s"}.`,
    );
    await p.screenshot({ path: new URL("results-narrow-900.png", SCREENS).pathname, fullPage: true });
    expect(consoleErrors).toEqual([]);
    await p.close();
  });
});

describe("chip taps on a commute search", () => {
  let commute: Harness;
  beforeAll(async () => {
    commute = await startHarness({ query: { mode: "rent", place: "Austin, TX", commute: [{ to: "UT Austin", max_minutes: 30 }] } });
  });
  afterAll(async () => commute?.close());

  it("tightens the commute by 5 minutes, and fact chips are not buttons", async () => {
    const p = await browser.newPage({ viewport: { width: 900, height: 900 } });
    trackErrors(p);
    await p.goto(commute.url);
    const w = p.frameLocator("#widget");
    await w.locator("[data-card]").first().waitFor();
    await expect(w.locator(".mchip.fact").count()).resolves.toBeGreaterThan(0);
    await expect(w.locator("button.mtap .mchip.fact").count()).resolves.toBe(0);
    await chipButton(w, 0, "commute:UT Austin").click();
    await expect.poll(async () => (await messages(p)).map((m) => m.text)).toEqual(["Show homes in Austin, TX within 25 min of UT Austin, same criteria otherwise."]);
    expect(consoleErrors).toEqual([]);
    await p.close();
  });
});

describe("screenshots", () => {
  it.each([390, 900])("results at %d px wide", async (width) => {
    const p = await openHost(width, 2);
    const w = p.frameLocator("#widget");
    if (width <= 480) {
      // One column on phones, and touch targets of at least 44 px.
      const xs = await w.locator("[data-card]").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().x));
      expect(new Set(xs).size).toBe(1);
      const heights = await w.locator("[data-card] button").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
      for (const h of heights) expect(h).toBeGreaterThanOrEqual(44);
    }
    // The host sizes the iframe (600 px to start) from the widget's
    // ui/notifications/size-changed, so the whole list shows without scrolling.
    const contentHeight = await w.locator("body").evaluate((b) => b.scrollHeight);
    await expect.poll(() => p.locator("#widget").evaluate((el) => Math.round(el.getBoundingClientRect().height))).toBeGreaterThanOrEqual(contentHeight - 2);
    expect(contentHeight).not.toBe(600);
    await p.screenshot({ path: new URL(`results-${width}.png`, SCREENS).pathname, fullPage: true });
    await p.close();
  });
});

describe("legacy fallback (window.openai, no MCP Apps host)", () => {
  it("renders from window.openai.toolOutput and calls tools through window.openai", async () => {
    const p = await browser.newPage({ viewport: { width: 900, height: 900 } });
    trackErrors(p);
    await p.goto(`${harness.url}legacy`);
    await p.locator("[data-card]").first().waitFor();
    await expect(p.locator("[data-card]").count()).resolves.toBe(6);
    await expect(p.locator("body").getAttribute("data-bridge")).resolves.toBe("none");
    const firstId = await p.locator("[data-card]").first().getAttribute("data-card");
    await p.locator("[data-view]").first().click();
    await p.locator("[data-testid=checks]").waitFor();
    const calls = await hostCalls(p);
    expect(calls).toContainEqual({ type: "callTool", name: "get_home", args: { id: firstId } });
    expect(calls).toContainEqual({ type: "widgetState", state: { open_home: firstId } });
    // Follow-ups go out through window.openai.sendFollowUpMessage.
    await p.locator("[data-act=back]").click();
    await p.locator("[data-kind=cheaper]").click();
    expect((await hostCalls(p)).filter((c) => c.type === "message").map((c) => c.text)).toEqual([
      "Show me cheaper homes in Austin, TX: same criteria, but rent up to $2,300/mo instead of $2,600/mo.",
    ]);
    expect(consoleErrors).toEqual([]);
    await p.close();
  });

  it("sends a 'not stated' chip tap through window.openai.sendFollowUpMessage", async () => {
    const p = await browser.newPage({ viewport: { width: 900, height: 900 } });
    trackErrors(p);
    await p.goto(`${harness.url}legacy`);
    await p.locator("[data-card]").first().waitFor();
    // 2191 Bullard Dr #303 doesn't say whether it has in-unit laundry.
    await chipButton(p, 2, "must_have:in_unit_laundry").click();
    expect((await messages(p)).map((m) => m.text)).toEqual(["Does 2191 Bullard Dr #303 confirm in-unit laundry? If not, only show homes that confirm it."]);
    expect(consoleErrors).toEqual([]);
    await p.close();
  });
});
