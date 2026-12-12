import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildReport, criterionName, handledCell } from "../../scripts/query-bank-report.js";
import { BANK, run } from "../fixtures/query-bank.js";

const committed = () => readFileSync(new URL("../../docs/QUERY-BANK.md", import.meta.url), "utf8");

describe("docs/QUERY-BANK.md", () => {
  it("matches the report script (run npm run docs:query-bank)", () => {
    expect(committed()).toBe(buildReport());
  });

  it("is deterministic, so CI can check it in", () => {
    expect(buildReport()).toBe(buildReport());
  });

  it("gives every case in the bank a row", () => {
    const rows = committed()
      .split("\n")
      .filter((l) => /^\| \d+ \|/.test(l));
    expect(rows).toHaveLength(BANK.length);
    for (const c of BANK) expect(rows.filter((r) => r.startsWith(`| ${c.n} |`))).toHaveLength(1);
  });

  it("names every receipt field the bank produces, and refuses one it has no name for", () => {
    for (const c of BANK) {
      for (const x of run(c.input).criteria) expect(criterionName(x.field), x.field).toBeTruthy();
    }
    // A new criterion field fails the report loudly instead of printing its raw name into the doc.
    expect(() => criterionName("walk_score_min")).toThrow(/no plain-English name/);
  });

  it("reports what the search could not do, not just what it could", () => {
    const declined = handledCell(run(BANK.find((c) => c.n === 9)!.input));
    expect(declined).toBe('Declined: "safe neighborhood" (fair housing).');

    const unsupported = handledCell(run(BANK.find((c) => c.n === 3)!.input));
    expect(unsupported).toBe('Applied: single story, no HOA, ADU. Not checked: "RV gate".');

    // Zero matches with nothing to offer says so, instead of going quiet.
    const empty = handledCell(run(BANK.find((c) => c.n === 13)!.input));
    expect(empty).toContain("Nothing matched; no single change or pair of changes adds a home");
  });
});
