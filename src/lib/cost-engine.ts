import type { LLMModel, Rates } from "../types";

// Money is held as BigInt units of 1e-15 USD, so sums and projections are exact.
const PRICE_SCALE = 1_000_000_000; // price per million tokens, in 1e-9 USD
const UNIT = 1e15;
export const toUsd = (units: bigint): number => Number(units) / UNIT;

function count(v: number, name: string, min = 0, max = 1e12): bigint {
  if (!Number.isFinite(v) || !Number.isInteger(v)) throw new RangeError(`${name} must be a whole number`);
  if (v < min || v > max) throw new RangeError(`${name} must be between ${min} and ${max}`);
  return BigInt(v);
}
function price(v: number): bigint {
  if (!Number.isFinite(v) || v < 0) throw new RangeError("Price must be a non-negative number");
  return BigInt(Math.round(v * PRICE_SCALE));
}

export interface Usage { inputTokens: number; outputTokens: number; cachedTokens?: number; requestsPerDay: number; daysPerMonth: number }
export interface Cost {
  input: number; output: number; perRequest: number; daily: number; monthly: number; annual: number;
  monthlyInput: number; monthlyOutput: number; monthlyUnits: bigint; cacheApplied: boolean;
}

export function calculateCost(rates: Rates, u: Usage): Cost {
  const input = count(u.inputTokens, "Input tokens");
  const output = count(u.outputTokens, "Output tokens");
  const cached = count(u.cachedTokens ?? 0, "Cached tokens");
  if (cached > input) throw new RangeError("Cached tokens cannot exceed input tokens");
  const reqs = count(u.requestsPerDay, "Requests per day", 0, 1e11);
  const days = count(u.daysPerMonth, "Operating days", 1, 31);
  const cacheApplied = cached > 0n && rates.cachedInput !== null;
  const inPrice = price(rates.input);
  const inUnits = cacheApplied ? (input - cached) * inPrice + cached * price(rates.cachedInput!) : input * inPrice;
  const outUnits = output * price(rates.output);
  const per = inUnits + outUnits;
  const month = per * reqs * days;
  return {
    input: toUsd(inUnits), output: toUsd(outUnits), perRequest: toUsd(per), daily: toUsd(per * reqs),
    monthly: toUsd(month), annual: toUsd(month * 12n), monthlyInput: toUsd(inUnits * reqs * days),
    monthlyOutput: toUsd(outUnits * reqs * days), monthlyUnits: month, cacheApplied,
  };
}

/** Picks the rate card that applies on a date, for a prompt length, with or without batch. */
export function ratesFor(m: LLMModel, inputTokens: number, batch: boolean, date: string):
  { rates: Rates; batchApplied: boolean; longApplied: boolean } | null {
  if (m.pricingStatus === "unavailable" || m.inputPricePerMillion === null || m.outputPricePerMillion === null) return null;
  const change = [...m.priceChanges].sort((a, b) => a.from.localeCompare(b.from)).filter((c) => c.from <= date).pop();
  let std: Rates = change?.rates ?? { input: m.inputPricePerMillion, output: m.outputPricePerMillion, cachedInput: m.cachedInputPricePerMillion };
  let bat = change ? change.batch : m.batch;
  const t = m.longContext;
  const longApplied = !!t && (t.inclusive ? inputTokens >= t.threshold : inputTokens > t.threshold);
  if (t && longApplied) { std = t.rates; bat = t.batch; }
  // A batch card with no cached rate means the cached discount is not quoted for batch.
  return batch && bat ? { rates: bat, batchApplied: true, longApplied } : { rates: std, batchApplied: false, longApplied };
}

/** Cost for a workload. Batch is used only when it is not dearer than standard (batch cards may lack a cached rate). */
export function priceFor(m: LLMModel, u: Usage, batch: boolean, date: string) {
  const std = ratesFor(m, u.inputTokens, false, date);
  if (!std) return null;
  const standard = { ...std, cost: calculateCost(std.rates, u), batchDearer: false };
  if (!batch) return standard;
  const card = ratesFor(m, u.inputTokens, true, date)!;
  if (!card.batchApplied) return standard;
  const cost = calculateCost(card.rates, u);
  return cost.monthlyUnits <= standard.cost.monthlyUnits && cost.perRequest <= standard.cost.perRequest
    ? { ...card, cost, batchDearer: false } : { ...standard, batchDearer: true };
}

export function savings(baseline: number, candidate: number): { absolute: number; percent: number | null } {
  const absolute = baseline - candidate;
  return { absolute, percent: baseline === 0 ? null : (absolute / baseline) * 100 };
}
export const budgetUse = (monthly: number, budget: number | null): number | null =>
  budget === null || budget <= 0 ? null : (monthly / budget) * 100;
