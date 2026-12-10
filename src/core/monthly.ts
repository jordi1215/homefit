/**
 * Itemized monthly cost of owning a home. Every number is an estimate and the
 * assumptions travel with the result.
 */

/** 30-year fixed rate assumption. A constant with a date, not a live quote. */
export const DEFAULT_RATE_PCT = 6.25;
export const RATE_AS_OF = "2026-12-09";
export const DEFAULT_DOWN_PCT = 20;
const PMI_ANNUAL_RATE = 0.005;

const STATE_RATES: Record<string, { tax: number; insurance: number }> = {
  TX: { tax: 0.0181, insurance: 0.0055 },
  CA: { tax: 0.0115, insurance: 0.0028 },
};
const DEFAULT_RATES = { tax: 0.011, insurance: 0.004 };

export interface MonthlyInput {
  price: number;
  down_pct?: number;
  rate_pct?: number;
  state?: string;
  hoa_monthly?: number;
  term_years?: number;
}

export interface MonthlyCost {
  total: number;
  parts: {
    principal_interest: number;
    property_tax: number;
    insurance: number;
    pmi: number;
    hoa: number;
  };
  loan_amount: number;
  assumptions: string[];
}

const cents = (x: number) => Math.round(x * 100) / 100;

/** Standard amortized payment. Rounded to the cent like a lender quote. */
export function principalAndInterest(loan: number, ratePct: number, termYears = 30): number {
  const n = termYears * 12;
  const r = ratePct / 100 / 12;
  if (loan <= 0) return 0;
  if (r === 0) return cents(loan / n);
  return cents((loan * r) / (1 - (1 + r) ** -n));
}

export function estimateMonthly(input: MonthlyInput): MonthlyCost {
  const down = input.down_pct ?? DEFAULT_DOWN_PCT;
  const rate = input.rate_pct ?? DEFAULT_RATE_PCT;
  const term = input.term_years ?? 30;
  const state = input.state?.toUpperCase();
  const rates = (state && STATE_RATES[state]) || DEFAULT_RATES;
  const loan = cents(input.price * (1 - down / 100));

  const parts = {
    principal_interest: principalAndInterest(loan, rate, term),
    property_tax: cents((input.price * rates.tax) / 12),
    insurance: cents((input.price * rates.insurance) / 12),
    pmi: down < 20 ? cents((loan * PMI_ANNUAL_RATE) / 12) : 0,
    hoa: cents(input.hoa_monthly ?? 0),
  };
  const total = cents(Object.values(parts).reduce((s, x) => s + x, 0));

  const assumptions = [
    `${down}% down, ${term}-year fixed at ${rate}%${input.rate_pct === undefined ? ` (assumed rate, as of ${RATE_AS_OF})` : ""}`,
    `Property tax ${(rates.tax * 100).toFixed(2)}% of price a year${state && STATE_RATES[state] ? ` (typical for ${state})` : " (national typical)"}`,
    `Home insurance ${(rates.insurance * 100).toFixed(2)}% of price a year (estimate)`,
    down < 20 ? `PMI ${(PMI_ANNUAL_RATE * 100).toFixed(1)}% of the loan a year, because down is under 20%` : "No PMI at 20% down or more",
    input.hoa_monthly ? `HOA $${input.hoa_monthly}/mo as listed` : "No HOA dues included",
  ];

  return { total, parts, loan_amount: loan, assumptions };
}
