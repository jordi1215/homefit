/**
 * Checks a running HomeFit server end to end, the way ChatGPT meets it, and
 * prints PASS or FAIL for each step.
 *
 *   npm run verify:live                       # the deployment
 *   npm run verify:live -- http://localhost:3000/mcp
 *
 * 1. /health answers, and names the widget template this deploy serves.
 * 2. Over MCP: tools/list links search_homes to that template, resources/read
 *    serves it with the street-map and "no photo" code and the tile host in
 *    both CSP keys (_meta.ui.csp and openai/widgetCSP), and it is the same
 *    build as this checkout.
 * 3. The icon initialize advertises: served as a 128 px PNG that another
 *    origin may show (Cross-Origin-Resource-Policy: cross-origin).
 * 4. A real Cupertino search_homes call.
 * 5. The served template rendered in Chromium with that result, under the CSP
 *    it declares, loading real OpenStreetMap tiles. A screenshot is saved.
 *
 * Needs network access and Playwright's Chromium (npx playwright install chromium).
 */
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { startHarness, type Harness } from "../harness/server.js";
import { TILE_HOST } from "../src/core/map-tiles.js";
import { WIDGET_HTML } from "../src/widget/html.js";
import { WIDGET_URI } from "../src/widget/version.js";

export const LIVE_URL = "https://homefit-theta.vercel.app/mcp";
export const CUPERTINO = { mode: "rent", place: "Cupertino, CA", beds_min: 2, pets: ["dog"] };

type Check = { ok: boolean; name: string; detail?: string };
const checks: Check[] = [];
const check = (ok: boolean, name: string, detail?: string) => {
  checks.push({ ok, name, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `\n      ${detail}` : ""}`);
  return ok;
};

async function main(url: string): Promise<boolean> {
  console.log(`Checking ${url}\n`);

  // 1. Health
  let served: string | undefined;
  let health: { version?: string; icon?: string } = {};
  try {
    const res = await fetch(url.replace(/\/mcp\/?$/, "/health"), { headers: { "cache-control": "no-cache" } });
    const h = (await res.json()) as { data?: { label?: string; listings?: number }; widget?: string; version?: string; icon?: string };
    served = h.widget;
    health = h;
    check(res.ok, "/health answers", `${h.data?.label} · ${h.data?.listings} listings · widget ${h.widget ?? "(not named: an older deploy)"}`);
    check(h.widget === WIDGET_URI, "the deploy serves this checkout's widget", h.widget === WIDGET_URI ? WIDGET_URI : `served ${h.widget ?? "an unversioned widget"}, this checkout builds ${WIDGET_URI}. Wait for the deploy to finish, or pull main.`);
  } catch (e) {
    check(false, "/health answers", String(e));
  }

  // 2 and 3. MCP, through the same harness the widget tests use.
  let harness: Harness;
  try {
    harness = await startHarness({ mcpUrl: url, query: CUPERTINO, csp: true });
  } catch (e) {
    check(false, "MCP: connect, list tools, read the widget, call search_homes", String(e));
    return false;
  }
  try {
    const { widgetUri, widgetHtml, widgetMeta } = harness;
    check(/^ui:\/\/homefit\/app-[0-9a-f]{12}\.html$/.test(widgetUri), "search_homes names a versioned widget template", widgetUri);
    if (served) check(widgetUri === served, "tools/list and /health agree on the template", `${widgetUri} / ${served}`);
    check(widgetHtml === WIDGET_HTML, "the served template is this checkout's build", widgetHtml === WIDGET_HTML ? undefined : "it differs: the deploy is older or newer than this checkout");
    check(["maptile", "nophoto", "nostreets", TILE_HOST].every((s) => widgetHtml.includes(s)), "the template has the street map and the no-photo label");
    const ui = (widgetMeta?.ui ?? {}) as { csp?: { resourceDomains?: string[] } };
    const oa = (widgetMeta?.["openai/widgetCSP"] ?? {}) as { resource_domains?: string[] };
    check(!!ui.csp?.resourceDomains?.includes(TILE_HOST), "_meta.ui.csp allows the tile host", JSON.stringify(ui.csp));
    check(!!oa.resource_domains?.includes(TILE_HOST), "openai/widgetCSP allows the tile host", JSON.stringify(oa));

    // The version and the icon ChatGPT shows beside the app's name.
    const info = harness.client.getServerVersion();
    check(!!info?.version && info.version === health.version, "initialize reports this deploy's version", `${info?.version} (/health: ${health.version ?? "not named"})`);
    const icons = info?.icons ?? [];
    check(icons.some((i) => /[?&]v=[0-9a-f]{12}$/.test(i.src) && i.src === health.icon), "the icon URL carries a hash of the icon, as /health names it", icons.map((i) => i.src).join(", "));
    check(icons.length > 0, "initialize advertises an icon", icons.map((i) => i.src).join(", "));
    for (const icon of icons) {
      try {
        const res = await fetch(icon.src);
        const png = Buffer.from(await res.arrayBuffer());
        const size = png.subarray(1, 4).toString("ascii") === "PNG" ? `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}` : "not a PNG";
        const corp = res.headers.get("cross-origin-resource-policy");
        check(
          res.status === 200 && res.headers.get("content-type") === icon.mimeType && (icon.sizes ?? []).includes(size) && corp === "cross-origin",
          `the icon is served as ${icon.mimeType} ${icon.sizes?.join(",")} that another origin may show`,
          `${icon.src}: ${res.status}, ${res.headers.get("content-type")}, ${size}, Cross-Origin-Resource-Policy ${corp ?? "missing"}`,
        );
      } catch (e) {
        check(false, "the icon loads", `${icon.src}: ${String(e)}`);
      }
    }

    const sc = harness.toolResult.structuredContent as
      | { homes?: { id: string; address: string; sqft?: number; watch_out: string[] }[]; total_matches?: number; data?: { label: string } }
      | undefined;
    const homes = sc?.homes ?? [];
    check(!harness.toolResult.isError && homes.length > 0, "search_homes finds Cupertino rentals for 2+ beds with a dog", `${sc?.total_matches ?? 0} matches · ${sc?.data?.label ?? ""}`);
    const alpine = homes.find((h) => h.address.startsWith("10301 Alpine Dr"));
    if (alpine) check(alpine.sqft === undefined && alpine.watch_out.some((w) => w.includes("check both")), "10301 Alpine Dr shows no 6,616 sq ft and says to check", alpine.watch_out.join(" | "));

    // 5. Render
    let browser;
    try {
      browser = await chromium.launch();
    } catch (e) {
      check(false, "Chromium starts", `${String(e).split("\n")[0]}\nRun: npx playwright install chromium`);
      return false;
    }
    try {
      const page = await browser.newPage({ viewport: { width: 760, height: 900 } });
      const tiles = { ok: 0, failed: 0 };
      const cspErrors: string[] = [];
      page.on("response", (r) => r.url().startsWith(TILE_HOST) && (r.ok() ? tiles.ok++ : tiles.failed++));
      page.on("requestfailed", (r) => r.url().startsWith(TILE_HOST) && tiles.failed++);
      page.on("console", (m) => /Content Security Policy/i.test(m.text()) && cspErrors.push(m.text()));
      await page.goto(harness.url);
      const frame = page.frameLocator("#widget");
      await frame.locator(".map .maptile").first().waitFor({ state: "attached", timeout: 20_000 });
      await page.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => {});
      const blocked = await frame.locator(".map.notiles").count();
      const nostreets = await frame.locator(".nostreets").first().isVisible();
      const nophoto = await frame.locator(".nophoto").count();
      const nophotoVisible = nophoto > 0 && (await frame.locator(".nophoto").first().isVisible());
      check(tiles.ok > 0 && tiles.failed === 0 && blocked === 0, "the map loads OpenStreetMap tiles", `${tiles.ok} tiles loaded, ${tiles.failed} failed${cspErrors.length ? `; CSP: ${cspErrors[0]}` : ""}`);
      check(!nostreets, 'the "no streets" caption is hidden');
      check(nophotoVisible, 'cards show the "no photo" label', `${nophoto} labels`);
      const shot = fileURLToPath(new URL("../verify-live.png", import.meta.url));
      await page.screenshot({ path: shot, fullPage: true });
      console.log(`\nScreenshot: ${shot}`);
    } finally {
      await browser.close();
    }
  } finally {
    await harness.close();
  }
  return checks.every((c) => c.ok);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const url = process.argv[2] ?? process.env.HOMEFIT_URL ?? LIVE_URL;
  const ok = await main(url).catch((e) => (check(false, "unexpected error", String(e)), false));
  const failed = checks.filter((c) => !c.ok).length;
  console.log(ok ? `\nALL ${checks.length} CHECKS PASS` : `\n${failed} of ${checks.length} CHECKS FAIL`);
  process.exit(ok ? 0 : 1);
}
