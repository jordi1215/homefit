import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildWidgetHtml, embeddedSource } from "../../scripts/build-widget.js";
import { generate } from "../../scripts/generate-demo-data.js";
import demo from "../../data/demo-listings.json" with { type: "json" };

describe("committed generated files", () => {
  it("data/demo-listings.json matches the seeded generator", () => {
    expect(generate()).toEqual(demo.listings);
  });

  it("labels every listing as demo data", () => {
    expect(demo.notice).toMatch(/^DEMO DATA/);
    expect(demo.listings).toHaveLength(123);
    for (const l of demo.listings) expect(l.source.kind).toBe("demo");
  });

  it("src/widget/html.ts matches app.html and main.ts (run npm run widget:build)", async () => {
    const embedded = readFileSync(new URL("../../src/widget/html.ts", import.meta.url), "utf8");
    expect(embedded).toBe(embeddedSource(await buildWidgetHtml()));
  });
});
