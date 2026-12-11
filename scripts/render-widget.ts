/**
 * Renders the widget's results view without a browser and checks the pin map's
 * geometry. The widget tests need Playwright's Chromium, which some sandboxes
 * can't download; this runs the real bundle under a small DOM shim instead, so
 * the map can still be proved.
 *
 *   npm run widget:render -- '{"mode":"rent","place":"Austin, TX","beds_min":2}'
 *   npm run widget:render -- '{"mode":"rent","place":"Zilker"}' fullscreen --html
 *
 * It reports every pin with its label and spot, then fails (exit 1) if two
 * labels overlap or one leaves the box. It does not lay out HTML or CSS, so it
 * says nothing about the map's size on screen, its colors or its themes: those
 * still need the widget tests.
 */
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { searchHomes } from "../src/core/search.js";
import type { SearchInput } from "../src/core/schemas.js";

/** Just enough DOM for the widget to boot and render once into a string. */
function shim(): { root: { innerHTML: string } } {
  const node = () => {
    const el = {
      attrs: {} as Record<string, string>,
      innerHTML: "",
      dataset: {} as Record<string, string>,
      style: {},
      parentNode: null,
      setAttribute: (k: string, v: string) => void (el.attrs[k] = v),
      getAttribute: (k: string) => el.attrs[k] ?? null,
      classList: { toggle: () => {}, add: () => {}, remove: () => {} },
      addEventListener: () => {},
      querySelector: () => null,
      querySelectorAll: () => [] as unknown[],
      appendChild: () => {},
      scrollIntoView: () => {},
    };
    return el;
  };
  const root = node();
  const g = globalThis as unknown as Record<string, unknown>;
  g.document = {
    getElementById: (id: string) => (id === "root" ? root : null),
    documentElement: node(),
    body: node(),
    querySelector: () => null,
    querySelectorAll: () => [],
    activeElement: null,
  };
  const win: Record<string, unknown> = { addEventListener: () => {} };
  win.parent = win; // no MCP Apps host: the widget falls back to window.openai
  g.window = win;
  g.self = win;
  return { root };
}

type Pin = { kind: string; label: string; x: number; y: number; w: number; spot: string };

/** Pulls each drawn pin out of the SVG. The markup is the artifact, so this reads it rather than the model behind it. */
function pinsIn(svg: string): Pin[] {
  const re = /<g class="pin([^"]*)"[^>]*?transform="translate\(([-\d.]+),([-\d.]+)\)"><rect[^>]*width="(\d+)"[^>]*><\/rect><text[^>]*>([^<]*)</g;
  return [...svg.matchAll(re)].map((m) => ({
    kind: m[1]!.trim() || "home",
    label: m[5]!,
    x: Number(m[2]),
    y: Number(m[3]),
    w: Number(m[4]),
    spot: `${m[2]},${m[3]}`,
  }));
}

const args = process.argv.slice(2);
const query = JSON.parse(args[0] ?? '{"mode":"rent","place":"Austin, TX","beds_min":2}') as SearchInput;
const mode = args.includes("fullscreen") ? "fullscreen" : "inline";
const result = searchHomes(query);
if (!result.ok) throw new Error(result.message);

const bundle = await build({
  entryPoints: [fileURLToPath(new URL("../src/widget/main.ts", import.meta.url))],
  bundle: true,
  write: false,
  format: "iife",
  platform: "browser",
  target: "es2020",
  logLevel: "silent",
});
const { root } = shim();
Object.assign((globalThis as unknown as { window: Record<string, unknown> }).window, {
  openai: { toolOutput: result.output, displayMode: mode, theme: "light" },
});
new Function(bundle.outputFiles[0]!.text)();

const box = mode === "fullscreen" ? { w: 600, h: 420 } : { w: 600, h: 240 };
const svg = root.innerHTML.match(new RegExp(`data-testid="${mode === "fullscreen" ? "map" : "minimap"}">(.*?)</svg>`, "s"));
if (args.includes("--html")) console.log(root.innerHTML);
console.log(`${result.output.homes.length} homes, ${result.output.commute_anchors.length} commute anchors, ${mode}`);
if (!svg) {
  console.log("no map drawn (no homes, or none with coordinates)");
  process.exit(0);
}

const pins = pinsIn(svg[1]!);
console.log(`${pins.length} pins in a ${box.w}x${box.h} box:`);
for (const p of pins) console.log(`  ${p.kind.padEnd(7)} ${p.label.padEnd(12)} at ${p.spot}`);

const problems: string[] = [];
for (const [i, a] of pins.entries()) {
  if (a.x - a.w / 2 < 0 || a.x + a.w / 2 > box.w || a.y - 11 < 0 || a.y + 11 > box.h) problems.push(`${a.label} is outside the box at ${a.spot}`);
  for (const b of pins.slice(i + 1)) {
    if (Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < 22) problems.push(`${a.label} at ${a.spot} overlaps ${b.label} at ${b.spot}`);
  }
}
for (const p of problems) console.log(`PROBLEM: ${p}`);
console.log(problems.length ? `${problems.length} problems` : "no overlapping labels, nothing outside the box");
process.exit(problems.length ? 1 : 0);
