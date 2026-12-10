import { describe, expect, it } from "vitest";
import { estimateMonthly, principalAndInterest } from "../../src/core/monthly.js";

describe("principal and interest", () => {
  // Standard 30-year fixed amortization values, as any mortgage calculator gives them.
  it.each([
    [400_000, 6, 2398.2],
    [300_000, 7, 1995.91],
    [200_000, 5, 1073.64],
    [500_000, 6.5, 3160.34],
    [100_000, 4, 477.42],
  ])("$%d at %d%% is $%d", (loan, rate, want) => {
    expect(principalAndInterest(loan, rate)).toBe(want);
  });

  it("handles a zero rate and a zero loan", () => {
    expect(principalAndInterest(360_000, 0)).toBe(1000);
    expect(principalAndInterest(0, 6)).toBe(0);
  });
});

describe("estimateMonthly", () => {
  it("itemizes a Texas purchase at 20% down", () => {
    const m = estimateMonthly({ price: 500_000, down_pct: 20, rate_pct: 6, state: "TX", hoa_monthly: 100 });
    expect(m.loan_amount).toBe(400_000);
    expect(m.parts).toEqual({ principal_interest: 2398.2, property_tax: 754.17, insurance: 229.17, pmi: 0, hoa: 100 });
    expect(m.total).toBe(3481.54);
  });

  it("adds PMI under 20% down", () => {
    const m = estimateMonthly({ price: 1_000_000, down_pct: 10, rate_pct: 6, state: "CA" });
    expect(m.loan_amount).toBe(900_000);
    expect(m.parts.pmi).toBe(375);
    expect(m.assumptions.join(" ")).toMatch(/PMI/);
  });

  it("labels the default rate as an assumption with a date", () => {
    expect(estimateMonthly({ price: 400_000 }).assumptions[0]).toMatch(/assumed rate, as of 2026-12-09/);
  });
});
