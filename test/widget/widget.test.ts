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
import { compareOutputSchema, searchOutputSchema, type SearchOutput } from "../../src/core/schemas.js";
import { startHarness, type Harness } from "../../harness/server.js";
import { TILE_HOST } from "../../src/core/map-tiles.js";
import { stubTiles, withStubTiles } from "./tiles.js";

type HostCall = {
  type: string;
  name?: string;
  args?: Record<string, unknown>;
  text?: string;
  role?: string;
  mode?: string;
  content?: { type: string; text: string }[];
  structuredContent?: unknown;
  state?: unknown;
};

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
  browser = withStubTiles(await chromium.launch());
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

  it("opens inline with the short map above the cards, and the tall one only on request", async () => {
    await expect(widget.locator("[data-testid=minimap]").count()).resolves.toBe(1);
    await expect(widget.locator("[data-testid=map]").count()).resolves.toBe(0);
    await expect(widget.locator("[data-act=fullscreen]").count()).resolves.toBe(1);
    expect((await hostCalls()).some((c) => c.type === "displayMode")).toBe(false);
    // The map leads, Zillow-style: it sits above the first card.
    const [map, cards] = [await widget.locator("[data-testid=minimap]").boundingBox(), await widget.locator("[data-testid=cards]").boundingBox()];
    expect(map!.y + map!.height).toBeLessThanOrEqual(cards!.y);
  });

  it("puts one price pin per card on the inline map, named by address and price", async () => {
    const pins = widget.locator("[data-testid=minimap] [data-pin]");
    await expect(pins.count()).resolves.toBe(6);
    // Same homes as the cards, in the same order.
    const ids = await widget.locator("[data-card]").evaluateAll((els) => els.map((e) => e.getAttribute("data-card")));
    await expect(pins.evaluateAll((els) => els.map((e) => e.getAttribute("data-pin")))).resolves.toEqual(ids);
    for (const label of await pins.allTextContents()) expect(label).toMatch(/^\$\d+(\.\d+)?[kM]$/);
    // "$2,300/mo" on the first card reads "$2.3k" on its pin.
    await expect(pins.first().textContent()).resolves.toBe("$2.3k");
    for (const [i, id] of ids.entries()) {
      const price = await widget.locator(`[data-card="${id}"] .price`).textContent();
      const address = (await widget.locator(`[data-card="${id}"] .facts`).nth(1).textContent())!.split(" · ")[0];
      await expect(pins.nth(i).getAttribute("aria-label")).resolves.toBe(`${address}, ${price}`);
      await expect(pins.nth(i).getAttribute("role")).resolves.toBe("button");
    }
    expect(consoleErrors).toEqual([]);
  });

  it("is 140-180 px of map at 400 px wide, over street tiles from the one declared host, credited", async () => {
    const requests: string[] = [];
    const p = await browser.newPage({ viewport: { width: 400, height: 900 }, deviceScaleFactor: 2 });
    p.on("request", (r) => requests.push(r.url()));
    trackErrors(p);
    await p.goto(harness.url);
    const w = p.frameLocator("#widget");
    await w.locator("[data-card]").first().waitFor();
    const box = await w.locator("[data-testid=minimap]").boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(140);
    expect(box!.height).toBeLessThanOrEqual(180);
    await expect(w.locator("[data-testid=minimap] svg").count()).resolves.toBe(1);
    // Tiles are the only outside images, all from the host the widget's CSP declares.
    const tiles = await w.locator("[data-testid=minimap] image.maptile").evaluateAll((els) => els.map((e) => e.getAttribute("href")!));
    expect(tiles.length).toBeGreaterThan(0);
    for (const href of tiles) expect(href).toMatch(new RegExp(`^${TILE_HOST}/\\d+/\\d+/\\d+\\.png$`));
    expect(requests.filter((u) => /^https?:\/\//.test(u) && !u.startsWith(harness.url) && !u.startsWith(`${TILE_HOST}/`))).toEqual([]);
    // OpenStreetMap's tile policy: the credit is shown on the map, not hidden.
    await expect(w.locator("[data-testid=minimap] .attrib").innerText()).resolves.toBe("© OpenStreetMap contributors");
    await expect(w.locator("[data-testid=minimap] .attrib").isVisible()).resolves.toBe(true);
    await expect(w.locator("[data-testid=minimap] .nostreets").isVisible()).resolves.toBe(false);
    expect(consoleErrors).toEqual([]);
    await p.screenshot({ path: new URL("results-inline-map-400.png", SCREENS).pathname, fullPage: true });
    await p.close();
  });

  it("falls back to the plain pin map, with every pin, when street tiles can't load", async () => {
    const p = await browser.newPage({ viewport: { width: 900, height: 900 } });
    await p.unrouteAll();
    await stubTiles(p, true);
    await p.goto(harness.url);
    const w = p.frameLocator("#widget");
    await w.locator("[data-card]").first().waitFor();
    const map = w.locator("[data-testid=minimap]");
    await expect.poll(() => map.getAttribute("class")).toContain("notiles");
    await expect(map.locator(".tiles").isVisible()).resolves.toBe(false);
    await expect(map.locator(".attrib").isVisible()).resolves.toBe(false);
    await expect(map.locator(".nostreets").isVisible()).resolves.toBe(true);
    await expect(map.locator("[data-pin]").count()).resolves.toBe(await w.locator("[data-card]").count());
    await p.close();
  });

  it("tapping an inline pin highlights its card and its own pin", async () => {
    const id = await widget.locator("[data-testid=minimap] [data-pin]").nth(2).getAttribute("data-pin");
    // By id, not by position: a highlighted pin is moved last in the SVG, so it is painted on top.
    const pin = widget.locator(`[data-testid=minimap] [data-pin="${id}"]`);
    await expect(widget.locator(`[data-card="${id}"]`).getAttribute("class")).resolves.not.toContain("hl");
    await pin.click();
    await expect(widget.locator(`[data-card="${id}"]`).getAttribute("class")).resolves.toContain("hl");
    await expect(pin.getAttribute("class")).resolves.toContain("hl");
    await expect(pin.evaluate((el) => el === el.parentElement!.lastElementChild)).resolves.toBe(true);
    // One at a time: the other pins and cards stay plain.
    await expect(widget.locator(".card.hl").count()).resolves.toBe(1);
    await expect(widget.locator(".pin.hl").count()).resolves.toBe(1);
    expect(await messages()).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  it("reaches an inline pin from the keyboard and highlights its card on Enter", async () => {
    const pin = widget.locator("[data-testid=minimap] [data-pin]").first();
    await expect(pin.getAttribute("tabindex")).resolves.toBe("0");
    const id = await pin.getAttribute("data-pin");
    await pin.focus();
    await expect(pin.evaluate((el) => el === document.activeElement)).resolves.toBe(true);
    await page.keyboard.press("Enter");
    await expect(widget.locator(`[data-card="${id}"]`).getAttribute("class")).resolves.toContain("hl");
    expect(consoleErrors).toEqual([]);
  });

  it("highlights a home's pin when its card takes the pointer", async () => {
    const id = await widget.locator("[data-card]").nth(3).getAttribute("data-card");
    await widget.locator(`[data-card="${id}"]`).hover();
    await expect(widget.locator(`[data-pin="${id}"]`).getAttribute("class")).resolves.toContain("hl");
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
    await expect.poll(async () => (await messages()).length).toBe(1);
    const [cheaper] = await messages();
    expect(cheaper!.role).toBe("user");
    // 90% of the $2,600 cap, rounded down to $50.
    expect(cheaper!.text).toBe("Show me cheaper homes in Austin, TX: same criteria, but rent up to $2,300/mo instead of $2,600/mo.");
  });

  it("'Compare top 3' calls compare_homes with the search's criteria and tells the model what is open", async () => {
    const out = harness.toolResult.structuredContent as SearchOutput;
    const ids = out.homes.slice(0, 3).map((h) => h.id);
    await widget.locator("[data-kind=compare-top]").click();
    await widget.locator("[data-testid=compare-homes]").waitFor();
    const calls = await hostCalls();
    expect(calls.filter((c) => c.type === "callTool")).toEqual([{ type: "callTool", name: "compare_homes", args: { ids, criteria: out.echo } }]);
    await expect.poll(async () => (await hostCalls()).filter((c) => c.type === "modelContext").at(-1)?.structuredContent).toEqual({ compare: ids });
    const ctx = (await hostCalls()).filter((c) => c.type === "modelContext").at(-1);
    expect(ctx?.content?.[0]?.text).toMatch(/^The user compared .* in the HomeFit widget\. The widget now shows:\nComparing 3 homes/);
    expect(await messages()).toEqual([]);
  });

  it("re-runs the search confirmed-only over tools/call when a 'not stated' pet chip is tapped", async () => {
    // Card 2 (204 Justin Ln) doesn't say whether dogs are allowed.
    const chip = chipButton(widget, 1, "pets:dog");
    await expect(chip.innerText()).resolves.toBe("dogs: not stated");
    await expect(chip.getAttribute("aria-label")).resolves.toBe("dogs: not stated. Show only homes that confirm that dogs are allowed");
    await chip.click();
    const args = {
      mode: "rent",
      place: "Austin, TX",
      max_price: 2600,
      beds_min: 2,
      pets: ["dog"],
      must_have: ["in_unit_laundry"],
      nice_to_have: ["fenced_yard"],
      other_requests: ["safe neighborhood", "lots of natural light"],
      must_have_strict: true,
    };
    await expect.poll(async () => (await hostCalls()).filter((c) => c.type === "callTool")).toEqual([{ type: "callTool", name: "search_homes", args }]);
    await expect.poll(() => widget.locator("[data-testid=receipt]").innerText()).toContain("(confirmed only)");
    await expect(widget.locator('.mchip.not_stated[data-field="pets:dog"]').count()).resolves.toBe(0);
    await expect(widget.locator('.mchip.not_stated[data-field="must_have:in_unit_laundry"]').count()).resolves.toBe(0);
    // After the re-run returns, the model gets the new result, not the old one.
    const res = await harness.client.callTool({ name: "search_homes", arguments: args });
    const fresh = { text: (res.content as { text: string }[])[0]!.text, out: searchOutputSchema.parse(res.structuredContent) };
    const context = await hostCalls().then((calls) => calls.filter((c) => c.type === "modelContext"));
    expect(context).toHaveLength(1);
    expect(context[0]).toEqual({
      type: "modelContext",
      content: [
        {
          type: "text",
          text:
            "The user re-ran the search from the HomeFit widget: show only homes whose listing confirms that dogs are allowed.\nThe widget now shows this result, replacing the earlier one:\n" +
            fresh.text,
        },
      ],
      structuredContent: { total_matches: fresh.out.total_matches, shown: fresh.out.homes.map((h) => h.id), criteria: args },
    });
    expect(fresh.out.total_matches).not.toBe((harness.toolResult.structuredContent as SearchOutput).total_matches);
    expect(await messages()).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  it("tells the model a re-run failed and keeps the old results on screen", async () => {
    await page.route("**/call", (route) =>
      route.fulfill({ contentType: "application/json", body: JSON.stringify({ isError: true, content: [{ type: "text", text: "Listing data is unavailable." }] }) }),
    );
    await chipButton(widget, 1, "pets:dog").click();
    await expect.poll(async () => (await hostCalls()).filter((c) => c.type === "modelContext")).toHaveLength(1);
    const [ctx] = (await hostCalls()).filter((c) => c.type === "modelContext");
    expect(ctx?.content?.[0]?.text).toMatch(/: show only homes .*It failed: Listing data is unavailable\. The widget still shows the previous results\.$/);
    expect(ctx!.structuredContent).toMatchObject({ failed: true });
    await expect(widget.locator("[data-card]").count()).resolves.toBe(6);
  });

  it("re-runs the search confirmed-only when a 'not stated' must-have chip is tapped", async () => {
    // Card 5 (2191 Bullard Dr #303) doesn't say whether it has in-unit laundry.
    await chipButton(widget, 4, "must_have:in_unit_laundry").click();
    const out = harness.toolResult.structuredContent as SearchOutput;
    await expect.poll(async () => (await hostCalls()).filter((c) => c.type === "callTool")).toEqual([
      { type: "callTool", name: "search_homes", args: { ...out.echo, must_have_strict: true } },
    ]);
    expect(await messages()).toEqual([]);
  });

  it("tightens the price cap to 90% when the met price chip is tapped", async () => {
    await chipButton(widget, 0, "max_price").click();
    await expect.poll(async () => (await messages()).map((m) => m.text)).toEqual(["Show homes in Austin, TX under $2,300/mo, same criteria otherwise."]);
  });

  it("asks for one more bedroom than the minimum when the met beds chip is tapped, from the keyboard", async () => {
    // Card 2 (204 Justin Ln) has 2 bd; card 1 has 3.
    const chip = chipButton(widget, 1, "beds_min");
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
    // 204 Justin Ln's only watch-out was the dog gap, so it shows none; 2191 Bullard Dr moves on to its next one.
    await expect(cards.nth(1).locator("[data-testid=watch-out]").count()).resolves.toBe(0);
    await expect(cards.nth(4).locator("[data-testid=watch-out]").innerText()).resolves.toBe("No fenced yard");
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

  it("'Compare selected' calls compare_homes for the two picked homes with the search's criteria", async () => {
    const compare = widget.locator(".bar [data-act=compare]");
    await expect(compare.isDisabled()).resolves.toBe(true);
    const ids = await widget.locator("[data-pick]").evaluateAll((els) => [els[1], els[3]].map((e) => e!.getAttribute("data-pick")));
    await widget.locator("[data-pick]").nth(1).check();
    await widget.locator("[data-pick]").nth(3).check();
    await compare.click();
    await widget.locator("[data-testid=compare-homes]").waitFor();
    const echo = (harness.toolResult.structuredContent as SearchOutput).echo;
    expect((await hostCalls()).filter((c) => c.type === "callTool")).toEqual([{ type: "callTool", name: "compare_homes", args: { ids, criteria: echo } }]);
    await expect(widget.locator("[data-compare]").evaluateAll((els) => els.map((e) => e.getAttribute("data-compare")))).resolves.toEqual(ids);
  });

  it("requests fullscreen and shows a pin map of six pins", async () => {
    await page.setViewportSize({ width: 1200, height: 800 });
    await widget.locator("[data-act=fullscreen]").click();
    await widget.locator("[data-testid=map]").waitFor();
    expect(await hostCalls()).toContainEqual({ type: "displayMode", mode: "fullscreen" });
    await expect(widget.locator("[data-pin]").count()).resolves.toBe(6);
    // By id, not by position: hovering a pin moves it last in the SVG, so .first() changes.
    const pinId = await widget.locator("[data-pin]").first().getAttribute("data-pin");
    await widget.locator(`[data-pin="${pinId}"]`).click();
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

  it("says what to do next right where Compare is ticked, and compares from there", async () => {
    const barHint = widget.locator("[data-testid=bar-hint]");
    await expect(barHint.textContent()).resolves.toBe("Tick Compare on 2 to 4 homes to see them side by side.");
    await expect(widget.locator("[data-act=clear-picks]").count()).resolves.toBe(0);
    const ids = await widget.locator("[data-pick]").evaluateAll((els) => [els[0], els[2]].map((e) => e!.getAttribute("data-pick")!));
    await widget.locator("[data-pick]").nth(0).check();
    // One pick: the ticked card itself says one more is needed.
    const hint = widget.locator(`[data-card="${ids[0]}"] [data-testid=pick-hint]`);
    await expect(hint.textContent()).resolves.toBe("Pick one more to compare");
    await expect(barHint.textContent()).resolves.toBe("1 home picked. Pick one more to compare.");
    await expect(widget.locator("[data-act=clear-picks]").count()).resolves.toBe(1);
    await widget.locator("[data-pick]").nth(2).check();
    // Two picks: the hint gives way to a Compare button on the card just ticked.
    await expect(widget.locator("[data-testid=pick-hint]").count()).resolves.toBe(0);
    const button = widget.locator(`[data-card="${ids[1]}"] [data-testid=pick-compare]`);
    await expect(button.textContent()).resolves.toBe("Compare these 2");
    await expect(widget.locator("[data-testid=pick-compare]").count()).resolves.toBe(1);
    await button.click();
    await widget.locator("[data-testid=compare-homes]").waitFor();
    const echo = (harness.toolResult.structuredContent as SearchOutput).echo;
    expect((await hostCalls()).filter((c) => c.type === "callTool")).toEqual([{ type: "callTool", name: "compare_homes", args: { ids, criteria: echo } }]);
    expect(consoleErrors).toEqual([]);
  });

  it("stops at 4 picks, the most compare_homes takes, and Clear unticks them all", async () => {
    for (const i of [0, 1, 2, 3]) await widget.locator("[data-pick]").nth(i).check();
    await expect(widget.locator("[data-testid=bar-hint]").textContent()).resolves.toBe("4 homes picked, the most at once.");
    await expect(widget.locator("[data-testid=pick-compare]").textContent()).resolves.toBe("Compare these 4");
    const disabled = await widget.locator("[data-pick]").evaluateAll((els) => els.map((e) => (e as HTMLInputElement).disabled));
    expect(disabled).toEqual([false, false, false, false, true, true]);
    await widget.locator("[data-act=clear-picks]").click();
    const after = await widget.locator("[data-pick]").evaluateAll((els) => els.map((e) => [(e as HTMLInputElement).checked, (e as HTMLInputElement).disabled]));
    expect(after).toEqual(Array(6).fill([false, false]));
    await expect(widget.locator(".bar [data-act=compare]").isDisabled()).resolves.toBe(true);
    await expect(widget.locator("[data-act=clear-picks]").count()).resolves.toBe(0);
    expect(consoleErrors).toEqual([]);
  });

  it("shows each home's verdict, monthly cost and why-matched chips in the compare view", async () => {
    const out = harness.toolResult.structuredContent as SearchOutput;
    await widget.locator("[data-kind=compare-top]").click();
    await widget.locator("[data-testid=compare-homes]").waitFor();
    const expected = compareOutputSchema.parse(
      (await harness.client.callTool({ name: "compare_homes", arguments: { ids: out.homes.slice(0, 3).map((h) => h.id), criteria: out.echo } })).structuredContent,
    );
    const cols = widget.locator("[data-compare]");
    await expect(cols.count()).resolves.toBe(3);
    await expect(widget.locator("[data-testid=verdict]").allInnerTexts()).resolves.toEqual([
      "Best for bedrooms: 3 bd",
      "Best for a fresh listing: 2 days on the market",
      "Best for lowest monthly cost: $1,600/mo",
    ]);
    await expect(widget.locator("[data-testid=monthly]").allInnerTexts()).resolves.toEqual(["$2,300/mo rent as listed", "$1,650/mo rent as listed", "$1,600/mo rent as listed"]);
    for (const [i, h] of expected.homes.entries()) {
      // The same chips as the home's result card.
      expect(h.matched).toEqual(out.homes[i]!.matched);
      await expect(cols.nth(i).locator(".mchip").allInnerTexts()).resolves.toEqual(h.matched.map((c) => (c.status === "met" ? `${c.label} ✓` : c.label)));
      await expect(cols.nth(i).locator(".caddr").innerText()).resolves.toBe(`#${i + 1} ${h.address}`);
      await expect(cols.nth(i).locator(".meta").innerText()).resolves.toBe("Demo data, not for sale");
    }
    // Compare chips are not buttons: their taps belong to the results list.
    await expect(widget.locator("[data-compare] button").count()).resolves.toBe(0);
    await expect(widget.locator("[data-testid=compare] thead th").allInnerTexts()).resolves.toEqual(["", "#1", "#2", "#3"]);
    await page.screenshot({ path: new URL("compare-900.png", SCREENS).pathname, fullPage: true });
    expect(consoleErrors).toEqual([]);
  });

  it("sends the exact follow-up messages under the compare view", async () => {
    await widget.locator("[data-kind=compare-top]").click();
    await widget.locator("[data-testid=compare-homes]").waitFor();
    const buttons = widget.locator("[data-testid=compare-follow-ups] button");
    await expect(buttons.allInnerTexts()).resolves.toEqual(["Tour-ready checklist for #1", "Show more like #2"]);
    // Same look as the results follow-up row.
    await expect(widget.locator("[data-testid=compare-follow-ups]").getAttribute("class")).resolves.toBe("next");
    await widget.locator("[data-kind=tour]").click();
    await widget.locator("[data-kind=more-like]").click();
    await expect.poll(async () => (await messages()).map((m) => [m.role, m.text])).toEqual([
      [
        "user",
        "Make a tour-ready checklist for 4508 Gattis School Rd (atx-rent-038): what to check in person and what to ask before applying.",
      ],
      [
        "user",
        "Show more homes like 204 Justin Ln (atx-rent-039): 2 bd townhouse in Crestview, Austin, $1,650/mo, with fenced yard and in-unit laundry.",
      ],
    ]);
  });

  it("renders a compare result without criteria: no chips, drive times from commute_to", async () => {
    const homes = (harness.toolResult.structuredContent as SearchOutput).homes;
    const r = await harness.client.callTool({ name: "compare_homes", arguments: { ids: homes.slice(0, 2).map((h) => h.id), commute_to: "UT Austin" } });
    await page.evaluate((res) => (window as unknown as { __deliver: (x: unknown) => Promise<void> }).__deliver(res), r);
    await widget.locator("[data-testid=compare-homes]").waitFor();
    await expect(widget.locator("[data-compare] .mchip").count()).resolves.toBe(0);
    await expect(widget.locator("[data-testid=verdict]").count()).resolves.toBe(2);
    for (const t of await widget.locator("[data-testid=commute]").allInnerTexts()) expect(t).toMatch(/^~\d+ min drive to UT Austin \(est\.\)$/);
    await expect(widget.locator("[data-testid=commute]").count()).resolves.toBe(2);
    await expect(widget.locator("[data-testid=compare-note]").count()).resolves.toBe(0);
    expect(consoleErrors).toEqual([]);
  });

  it("says a commute place it could not find, instead of a compare with no drive-time row", async () => {
    const homes = (harness.toolResult.structuredContent as SearchOutput).homes;
    const r = await harness.client.callTool({ name: "compare_homes", arguments: { ids: homes.slice(0, 2).map((h) => h.id), commute_to: "Mars" } });
    await page.evaluate((res) => (window as unknown as { __deliver: (x: unknown) => Promise<void> }).__deliver(res), r);
    await widget.locator("[data-testid=compare-homes]").waitFor();
    await expect(widget.locator("[data-testid=compare-note]").innerText()).resolves.toMatch(/don't know where "Mars" is/);
    await expect(widget.locator("[data-testid=commute]").count()).resolves.toBe(0);
    expect(consoleErrors).toEqual([]);
  });

  it("shows a failed tool result as an error, keeping the results it already had", async () => {
    const bad = await harness.client.callTool({ name: "get_home", arguments: { id: "no-such-home" } });
    expect(bad.isError).toBe(true);
    await page.evaluate((res) => (window as unknown as { __deliver: (x: unknown) => Promise<void> }).__deliver(res), bad);
    await widget.locator("[data-testid=error]").waitFor();
    await expect(widget.locator("[data-testid=error]").innerText()).resolves.toMatch(/No home with id "no-such-home"/);
    // The search results stay on screen under the error.
    await expect(widget.locator("[data-card]").count()).resolves.toBe(6);
    expect(consoleErrors).toEqual([]);
  });
});

/** The first thing the host delivers is an error: there is no earlier view to fall back on. */
describe("an error as the first result", () => {
  let failed: Harness;
  beforeAll(async () => {
    failed = await startHarness({ query: { mode: "buy", place: "Seattle, WA" } });
  });
  afterAll(async () => failed?.close());

  it("shows the message and no empty loading view", async () => {
    expect(failed.toolResult.isError).toBe(true);
    const p = await browser.newPage({ viewport: { width: 900, height: 900 } });
    trackErrors(p);
    await p.goto(failed.url);
    const w = p.frameLocator("#widget");
    await w.locator("[data-testid=error]").waitFor();
    await expect(w.locator("[data-testid=error]").innerText()).resolves.toMatch(/Covered areas: Austin, TX; SF Peninsula, CA; South Bay, CA/);
    await expect(w.locator(".empty").count()).resolves.toBe(0);
    await expect(w.locator("[data-card]").count()).resolves.toBe(0);
    expect(consoleErrors).toEqual([]);
    await p.close();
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
    await expect(w.locator("[data-testid=follow-ups] button").allInnerTexts()).resolves.toEqual(["Show cheaper", "Drop the “2+ beds” filter", "Search Crestview (2 fit)"]);
    await expect(w.locator("[data-kind=compare-top]").count()).resolves.toBe(0);
    await p.screenshot({ path: new URL("results-narrow-900.png", SCREENS).pathname, fullPage: true });
    // The drop re-runs the search over tools/call with the filter removed, and the new results replace the list.
    await w.locator("[data-kind=drop]").click();
    await expect.poll(async () => (await hostCalls(p)).filter((c) => c.type === "callTool")).toEqual([
      { type: "callTool", name: "search_homes", args: { mode: "rent", place: "Zilker", max_price: 2200, must_have: ["garage"] } },
    ]);
    await expect.poll(() => w.locator("[data-card]").count()).toBe(1 + out.relaxation!.adds);
    expect(await messages(p)).toEqual([]);
    expect(consoleErrors).toEqual([]);
    await p.close();
  });
});

describe("follow-ups on a narrow confirmed-only search", () => {
  const query = { mode: "rent", place: "Austin, TX", max_price: 1700, beds_min: 1, must_have: ["fenced_yard"], must_have_strict: true };
  let narrow: Harness;
  beforeAll(async () => {
    narrow = await startHarness({ query });
  });
  afterAll(async () => narrow?.close());

  it("offers 'Allow homes that don't say' before dropping the must-have, and re-runs without strict", async () => {
    const out = narrow.toolResult.structuredContent as SearchOutput;
    expect(out.relaxation?.field).toBe("must_have_strict");
    const p = await browser.newPage({ viewport: { width: 900, height: 900 } });
    trackErrors(p);
    await p.goto(narrow.url);
    const w = p.frameLocator("#widget");
    await w.locator("[data-card]").first().waitFor();
    await expect(w.locator("[data-testid=follow-ups] button").allInnerTexts()).resolves.toEqual(["Allow homes that don't say", "Show cheaper", "Compare top 2"]);
    await expect(w.locator("[data-testid=relaxation]").innerText()).resolves.toBe(`Allowing homes that don't say adds ${out.relaxation!.adds} homes.`);
    await w.locator("[data-kind=drop]").click();
    const { must_have_strict: _, ...loose } = query;
    await expect.poll(async () => (await hostCalls(p)).filter((c) => c.type === "callTool")).toEqual([{ type: "callTool", name: "search_homes", args: loose }]);
    expect(consoleErrors).toEqual([]);
    await p.close();
  });
});

describe("near misses instead of a dead end", () => {
  const SAN_MATEO = { mode: "buy", place: "San Mateo", max_price: 1_600_000, beds_min: 3, commute: [{ to: "Stanford", max_minutes: 25 }] };
  const PALO_ALTO = { mode: "buy", place: "Palo Alto", max_price: 2_000_000 };
  let sanMateo: Harness;
  let paloAlto: Harness;
  beforeAll(async () => {
    [sanMateo, paloAlto] = await Promise.all([startHarness({ query: SAN_MATEO }), startHarness({ query: PALO_ALTO })]);
  });
  afterAll(async () => {
    await sanMateo?.close();
    await paloAlto?.close();
  });

  async function open(h: Harness, width = 900, path = ""): Promise<{ p: Page; w: FrameLocator | Page }> {
    const p = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: width <= 480 ? 2 : 1 });
    trackErrors(p);
    await p.goto(h.url + path);
    const w = path ? p : p.frameLocator("#widget");
    await w.locator("[data-testid=near-misses]").waitFor();
    return { p, w };
  }

  it("shows 'Close, but not a match' in place of the empty state, each miss as a chip, apart from match cards", async () => {
    const out = sanMateo.toolResult.structuredContent as SearchOutput;
    const { p, w } = await open(sanMateo);
    await expect(w.locator(".sub").first().innerText()).resolves.toMatch(/^0 matches/);
    await expect(w.locator("[data-card]").count()).resolves.toBe(0);
    const section = w.locator("[data-testid=near-misses]");
    await expect(section.locator("h2").innerText()).resolves.toBe("Close, but not a match");
    const cards = section.locator("[data-near]");
    await expect(cards.count()).resolves.toBe(out.near_misses.length);
    await expect(cards.first().locator("[data-testid=miss-chips] .mchip").allInnerTexts()).resolves.toEqual([
      "✗ 2 bd (you asked 3+)",
      "✗ ~28 min to Stanford (limit 25)",
    ]);
    // Not a match: dashed border, no Compare box, and miss chips styled apart from met chips.
    await expect(cards.first().evaluate((el) => getComputedStyle(el).borderTopStyle)).resolves.toBe("dashed");
    await expect(section.locator("input[data-pick]").count()).resolves.toBe(0);
    await expect(w.locator(".mchip.miss").first().evaluate((el) => getComputedStyle(el).color)).resolves.not.toBe("rgb(26, 127, 55)");
    await expect(w.locator("[data-testid=relaxation]").innerText()).resolves.toBe("Dropping “3+ beds” and “25 min or less to Stanford University” adds 2 homes.");
    // Nothing matched, so there is nothing to pin: no map above the near misses.
    await expect(w.locator("[data-testid=minimap]").count()).resolves.toBe(0);
    expect(consoleErrors).toEqual([]);
    await p.close();
  });

  it("re-runs the search without both filters over tools/call when the two-filter drop is tapped", async () => {
    const out = sanMateo.toolResult.structuredContent as SearchOutput;
    const { p, w } = await open(sanMateo);
    await expect(w.locator("[data-testid=follow-ups] button").allInnerTexts()).resolves.toEqual(["Drop 3+ beds and the Stanford limit", "Search San Carlos (1 fits)"]);
    await w.locator("[data-kind=drop]").click();
    await expect.poll(async () => (await hostCalls(p)).filter((c) => c.type === "callTool")).toEqual([
      { type: "callTool", name: "search_homes", args: { mode: "buy", place: "San Mateo", max_price: 1_600_000 } },
    ]);
    await expect.poll(() => w.locator("[data-card]").count()).toBe(out.relaxation!.adds);
    await expect
      .poll(async () => (await hostCalls(p)).filter((c) => c.type === "modelContext").at(-1)?.structuredContent)
      .toEqual({ total_matches: out.relaxation!.adds, shown: expect.any(Array), criteria: out.relaxation!.args });
    expect(await messages(p)).toEqual([]);
    expect(consoleErrors).toEqual([]);
    await p.close();
  });

  it("offers the nearby area that has matches and re-runs the search there", async () => {
    const { p, w } = await open(paloAlto);
    await expect(w.locator("[data-testid=nearby]").innerText()).resolves.toBe("Menlo Park, CA has 2 that fit the same search.");
    await expect(w.locator("[data-testid=follow-ups] button").allInnerTexts()).resolves.toEqual(["Drop the “Price up to $2,000,000” filter", "Search Menlo Park (2 fit)"]);
    await w.locator("[data-kind=nearby]").click();
    await expect.poll(async () => (await hostCalls(p)).filter((c) => c.type === "callTool")).toEqual([
      { type: "callTool", name: "search_homes", args: { mode: "buy", place: "Menlo Park", max_price: 2_000_000 } },
    ]);
    await expect.poll(() => w.locator("[data-card]").count()).toBe(2);
    await expect(w.locator(".head h1").innerText()).resolves.toBe("Menlo Park, CA");
    expect(consoleErrors).toEqual([]);
    await p.close();
  });

  it("sends the suggestion as a chat message when the host can't call tools", async () => {
    const { p, w } = await open(paloAlto, 900, "legacy");
    await p.evaluate(() => delete (window as unknown as { openai: { callTool?: unknown } }).openai.callTool);
    await w.locator("[data-kind=nearby]").click();
    await w.locator("[data-kind=drop]").click();
    expect((await messages(p)).map((m) => m.text)).toEqual([
      "Search Menlo Park, CA instead, same criteria otherwise. It has 2 homes that fit.",
      "Search again in Palo Alto, CA without the “Price up to $2,000,000” filter and keep everything else. That should add 3 homes.",
    ]);
    expect((await hostCalls(p)).filter((c) => c.type === "callTool")).toEqual([]);
    expect(consoleErrors).toEqual([]);
    await p.close();
  });

  it("is readable at 400 px: one column, no sideways scroll, 44 px buttons", async () => {
    const { p, w } = await open(sanMateo, 400);
    const xs = await w.locator("[data-near]").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().x));
    expect(new Set(xs).size).toBe(1);
    await expect(w.locator("body").evaluate((b) => b.scrollWidth <= window.innerWidth)).resolves.toBe(true);
    const overflow = await w.locator("[data-near] *").evaluateAll((els) =>
      els.filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== "inline").map((e) => e.className + ": " + (e.textContent ?? "").slice(0, 40)),
    );
    expect(overflow).toEqual([]);
    for (const h of await w.locator("[data-testid=follow-ups] button, [data-near] button").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height))) {
      expect(h).toBeGreaterThanOrEqual(44);
    }
    await p.screenshot({ path: new URL("near-misses-400.png", SCREENS).pathname, fullPage: true });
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

  it("marks the commute anchor on the inline map, apart from the homes", async () => {
    const p = await browser.newPage({ viewport: { width: 900, height: 900 } });
    trackErrors(p);
    await p.goto(commute.url);
    const w = p.frameLocator("#widget");
    await w.locator("[data-card]").first().waitFor();
    const map = w.locator("[data-testid=minimap]");
    const anchor = map.locator(".pin.anchor");
    await expect(anchor.count()).resolves.toBe(1);
    await expect(anchor.textContent()).resolves.toBe("UT Austin");
    // The anchor is a place, not a listing: it marks its own spot, opens no card and takes no focus.
    await expect(map.locator("circle.spot").count()).resolves.toBe(1);
    await expect(anchor.getAttribute("data-pin")).resolves.toBeNull();
    await expect(anchor.getAttribute("tabindex")).resolves.toBeNull();
    await expect(map.locator("[data-pin]").count()).resolves.toBe(await w.locator("[data-card]").count());
    await expect(map.locator("svg").getAttribute("aria-label")).resolves.toContain("Commute anchor: UT Austin");
    // Its label looks different from a price pin's.
    const fill = (l: typeof anchor) => l.locator("rect").evaluate((el) => getComputedStyle(el).fill);
    expect(await fill(anchor)).not.toBe(await fill(map.locator("[data-pin]").first()));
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

describe("compare at 400 px", () => {
  it("stacks the homes in one column and clips no text", async () => {
    const p = await openHost(400, 2);
    const w = p.frameLocator("#widget");
    await w.locator("[data-kind=compare-top]").click();
    await w.locator("[data-testid=compare-homes]").waitFor();
    const xs = await w.locator("[data-compare]").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().x));
    expect(xs).toHaveLength(3);
    expect(new Set(xs).size).toBe(1);
    // Nothing inside a column is wider than its box, and the page itself doesn't scroll sideways.
    const overflow = await w.locator("[data-compare], [data-compare] *").evaluateAll((els) =>
      els.filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== "inline").map((e) => e.className + ": " + (e.textContent ?? "").slice(0, 40)),
    );
    expect(overflow).toEqual([]);
    await expect(w.locator("body").evaluate((b) => b.scrollWidth <= window.innerWidth)).resolves.toBe(true);
    // The side-by-side rows scroll inside their own box rather than being cut off.
    await expect(w.locator(".scroll").evaluate((e) => getComputedStyle(e).overflowX)).resolves.toBe("auto");
    for (const v of await w.locator("[data-testid=verdict]").allInnerTexts()) expect(v.length).toBeGreaterThan(10);
    await p.screenshot({ path: new URL("compare-400.png", SCREENS).pathname, fullPage: true });
    expect(consoleErrors).toEqual([]);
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

  it("compares through window.openai.callTool and sends a compare follow-up through sendFollowUpMessage", async () => {
    const p = await browser.newPage({ viewport: { width: 900, height: 900 } });
    trackErrors(p);
    await p.goto(`${harness.url}legacy`);
    await p.locator("[data-card]").first().waitFor();
    const out = harness.toolResult.structuredContent as SearchOutput;
    await p.locator("[data-kind=compare-top]").click();
    await p.locator("[data-testid=compare-homes]").waitFor();
    const calls = await hostCalls(p);
    expect(calls).toContainEqual({ type: "callTool", name: "compare_homes", args: { ids: out.homes.slice(0, 3).map((h) => h.id), criteria: out.echo } });
    await expect(p.locator("[data-testid=verdict]").count()).resolves.toBe(3);
    await p.locator("[data-kind=more-like]").click();
    expect((await messages(p)).map((m) => m.text)).toEqual([
      "Show more homes like 204 Justin Ln (atx-rent-039): 2 bd townhouse in Crestview, Austin, $1,650/mo, with fenced yard and in-unit laundry.",
    ]);
    expect(consoleErrors).toEqual([]);
    await p.close();
  });

  it("sends a 'not stated' chip tap as a chat message when the host can't call tools", async () => {
    const p = await browser.newPage({ viewport: { width: 900, height: 900 } });
    trackErrors(p);
    await p.goto(`${harness.url}legacy`);
    await p.locator("[data-card]").first().waitFor();
    await p.evaluate(() => delete (window as unknown as { openai: { callTool?: unknown } }).openai.callTool);
    // Re-render so the chip's label reflects a host without tools/call.
    await p.locator("[data-chip]").first().click();
    // 2191 Bullard Dr #303 doesn't say whether it has in-unit laundry.
    await chipButton(p, 4, "must_have:in_unit_laundry").click();
    await expect(chipButton(p, 4, "must_have:in_unit_laundry").getAttribute("aria-label")).resolves.toBe(
      "laundry: not stated. Ask whether 2191 Bullard Dr #303 confirms it",
    );
    expect((await messages(p)).map((m) => m.text)).toEqual(["Does 2191 Bullard Dr #303 confirm in-unit laundry? If not, only show homes that confirm it."]);
    expect((await hostCalls(p)).filter((c) => c.type === "callTool")).toEqual([]);
    expect(consoleErrors).toEqual([]);
    await p.close();
  });
});
