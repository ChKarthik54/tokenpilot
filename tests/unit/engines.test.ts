import { test } from "node:test";
import assert from "node:assert/strict";
import { budgetUse, calculateCost, ratesFor, savings } from "../../src/lib/cost-engine";
import { analyze } from "../../src/lib/recommendation-engine";
import { suggestions } from "../../src/lib/optimization-engine";
import { estimateTokens } from "../../src/lib/token-estimator";
import { fieldErrors } from "../../src/lib/validators";
import { csvCell, toCsv, toJson } from "../../src/lib/export";
import { load, save, emptyState } from "../../src/lib/storage";
import { usd } from "../../src/lib/utils";
import { getModel, models } from "../../src/services/model.service";
import type { Workload } from "../../src/types";

const R = { input: 0.15, output: 0.6, cachedInput: 0.015 };
const U = { inputTokens: 2000, outputTokens: 500, requestsPerDay: 1000, daysPerMonth: 30 };
const W: Workload = { name: "t", prompt: "", category: "Classification", ...U, cachedTokens: 0, budget: 100, preference: "cost",
  providers: [], modelIds: [], requiredContext: 0, requiredOutput: 0, capabilities: [], batch: false, includeUnverified: false, baselineId: "claude-opus-5-5" };
const D = "2026-12-16";

test("required cost case is exact", () => {
  const c = calculateCost(R, U);
  assert.deepEqual([c.input, c.output, c.perRequest, c.daily, c.monthly, c.annual], [0.0003, 0.0003, 0.0006, 0.6, 18, 216]);
});
test("cached tokens are not double counted", () => {
  assert.equal(calculateCost(R, { ...U, cachedTokens: 1000 }).input, 0.000165);
  assert.equal(calculateCost({ ...R, cachedInput: null }, { ...U, cachedTokens: 1000 }).input, 0.0003);
});
test("invalid numbers are rejected", () => {
  for (const patch of [{ inputTokens: -1 }, { outputTokens: 1.5 }, { inputTokens: NaN }, { requestsPerDay: Infinity }, { daysPerMonth: 0 }, { daysPerMonth: 32 }, { cachedTokens: 2001 }])
    assert.throws(() => calculateCost(R, { ...U, ...patch }), RangeError);
});
test("large values stay finite; zero baseline and budget are handled", () => {
  assert.ok(Number.isFinite(calculateCost(R, { inputTokens: 1e7, outputTokens: 1e6, requestsPerDay: 1e11, daysPerMonth: 31 }).annual));
  assert.equal(savings(0, 0).percent, null);
  assert.equal(savings(100, 25).percent, 75);
  assert.equal(budgetUse(10, 0), null);
  assert.equal(budgetUse(10, null), null);
  assert.equal(budgetUse(18, 100), 18);
});
test("tiered and dated prices", () => {
  const haiku = getModel("claude-haiku-5-5")!;
  assert.equal(ratesFor(haiku, 100_000, false, D)!.rates.input, 0.1);
  assert.equal(ratesFor(haiku, 100_001, false, D)!.rates.input, 0.5);
  assert.equal(ratesFor(getModel("grok-4.7")!, 200_000, false, D)!.rates.input, 4);
  const g = getModel("gemini-3.8-flash")!;
  assert.equal(ratesFor(g, 10, false, "2026-12-31")!.rates.input, 0.75);
  assert.equal(ratesFor(g, 10, false, "2027-01-01")!.rates.input, 1.5);
  assert.equal(ratesFor(g, 10, true, "2027-01-01")!.rates.input, 0.75);
  assert.equal(ratesFor({ ...g, inputPricePerMillion: null }, 10, false, D), null);
});
test("recommendation filters, explains and ranks", () => {
  const a = analyze(models, W, {}, D);
  assert.ok(a.recommended);
  assert.ok(a.ranked.every((e) => e.cost!.monthly >= a.recommended!.cost!.monthly));
  assert.ok(a.excluded.every((e) => e.reasons.length > 0));
  assert.equal(a.ranked.length + a.excluded.length, models.length);
  assert.ok(a.excluded.some((e) => e.model.id === "gemini-4-argon"));
  assert.ok(a.savings!.absolute > 0);
});
test("unverified limits are excluded unless allowed", () => {
  const off = analyze(models, W, {}, D), on = analyze(models, { ...W, includeUnverified: true }, {}, D);
  assert.ok(!off.ranked.some((e) => e.model.provider === "Mistral"));
  assert.ok(on.ranked.some((e) => e.model.provider === "Mistral"));
});
test("no match never relaxes constraints", () => {
  const a = analyze(models, { ...W, inputTokens: 5_000_000 }, {}, D);
  assert.equal(a.recommended, null);
  assert.ok(a.adjustments.length > 0);
});
test("missing scores fall back to cost; user scores change ranking", () => {
  const w = { ...W, preference: "quality" as const };
  const fallback = analyze(models, w, {}, D);
  assert.equal(fallback.usedWeights.cost, 1);
  assert.ok(fallback.limitations.some((l) => l.includes("quality")));
  const scores = Object.fromEntries(models.map((m) => [m.id, { quality: m.id === "claude-opus-5-5" ? 100 : 10, speed: 50 }]));
  assert.equal(analyze(models, w, scores, D).recommended!.model.id, "claude-opus-5-5");
});
test("identical costs and ties are deterministic", () => {
  const two = ["b", "a"].map((id) => ({ ...getModel("deepseek-flash")!, id }));
  const a = analyze(two, { ...W, baselineId: null }, {}, D);
  assert.deepEqual(a.ranked.map((e) => [e.model.id, e.score]), [["a", 100], ["b", 100]]);
});
test("suggestions are positive and recalculated", () => {
  const s = suggestions(analyze(models, W, {}, D), W);
  assert.ok(s.length >= 2 && s.every((x) => x.monthlySaving > 0));
});
test("token estimator handles empty, whitespace, unicode", () => {
  assert.equal(estimateTokens("").tokens, 0);
  assert.equal(estimateTokens("  \n\t ").words, 0);
  assert.equal(estimateTokens("你好世界").tokens, 4);
  assert.equal(estimateTokens("👍").characters, 1);
  assert.ok(estimateTokens("नमस्ते दुनिया").tokens > 0);
});
test("validation messages", () => {
  assert.deepEqual(fieldErrors(W), {});
  assert.ok(fieldErrors({ ...W, cachedTokens: 9999 }).cachedTokens);
  assert.ok(fieldErrors({ ...W, daysPerMonth: 40 }).daysPerMonth);
});
test("export and storage", () => {
  assert.equal(csvCell("=1+1"), "'=1+1");
  assert.equal(csvCell('a,"b"'), '"a,""b"""');
  const a = analyze(models, W, {}, D);
  assert.equal(toCsv(a.ranked).split("\n").length, a.ranked.length + 1);
  assert.doesNotThrow(() => JSON.parse(toJson(a)));
  const mem = new Map<string, string>();
  const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
  save(store, { ...emptyState(), last: W });
  assert.equal(load(store).last!.name, "t");
  mem.set("tokenpilot.v1", "{broken");
  assert.equal(load(store).last, null);
});
test("small costs keep precision", () => { assert.equal(usd(0.0006), "$0.0006"); assert.equal(usd(null), "Unknown"); assert.equal(usd(18), "$18.00"); });
