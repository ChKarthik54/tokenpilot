import { test } from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import catalog from "../../src/data/models.json";
import { calculateCost, priceFor } from "../../src/lib/cost-engine";
import { KEY, emptyState, load, save } from "../../src/lib/storage";
import { getModel } from "../../src/services/model.service";

const read = (value: unknown) => load({ getItem: () => JSON.stringify(value), setItem() {} });
const W = { name: "t", prompt: "secret customer text", category: "Translation" as const, inputTokens: 1, outputTokens: 1, cachedTokens: 0, requestsPerDay: 1,
  daysPerMonth: 1, budget: null, preference: "cost" as const, providers: [], modelIds: [], requiredContext: 0, requiredOutput: 0, capabilities: [],
  batch: false, includeUnverified: false, baselineId: null };

test("corrupted storage falls back field by field", () => {
  const s = read({ version: 1, scores: null, compare: null, theme: "<x>", draft: { providers: null, prompt: 5, name: "kept" },
    history: [null, { id: "1", savedAt: "d", workload: W, model: { a: 1 }, monthly: 1 }, { id: "2", savedAt: "d", workload: W, model: null, monthly: null }] });
  assert.deepEqual([s.scores, s.compare, s.theme, s.draft, s.history.map((h) => h.id)], [{}, [], "dark", { name: "kept" }, ["2"]]);
  for (const bad of [null, 5, "x", [], { version: 2 }]) assert.deepEqual(read(bad), emptyState());
  const hostile = load({ getItem: () => '{"version":1,"scores":{"__proto__":{"quality":1},"m":{"quality":500,"speed":5}}}', setItem() {} });
  assert.equal(Object.getPrototypeOf(hostile.scores), Object.prototype);
  assert.equal(hostile.scores.m!.quality, undefined);
});
test("prompts are never written to storage; older entries without snapshots still load", () => {
  const mem = new Map<string, string>();
  const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
  save(store, { ...emptyState(), draft: W, last: W, history: [{ id: "1", savedAt: "d", workload: W, model: null, monthly: null }] });
  assert.ok(!mem.get(KEY)!.includes("secret"));
  assert.equal(load(store).history.length, 1);
});
test("batch is never dearer than standard", () => {
  // 85,000 cached of 90,000 input, expected values worked by hand from the Opus 5.5 card:
  // standard = (5,000 x 4 + 85,000 x 0.20 + 500 x 20) / 1e6 = 0.047 per request, 1,410 per month.
  const u = { ...W, inputTokens: 90_000, cachedTokens: 85_000, outputTokens: 500, requestsPerDay: 1000, daysPerMonth: 30 };
  const r = priceFor(getModel("claude-opus-5-5")!, u, true, "2026-12-17")!;
  assert.equal(r.cost.monthly, 1410);
  assert.equal(r.batchDearer, true);
});
test("independent cost values and linearity", () => {
  const rates = { input: 3, output: 15, cachedInput: 0.3 };
  assert.equal(calculateCost(rates, { inputTokens: 10_000, cachedTokens: 8_000, outputTokens: 1_000, requestsPerDay: 7, daysPerMonth: 22 }).monthly, 3.6036);
  for (let n = 1; n < 2000; n += 37) {
    const one = calculateCost(rates, { inputTokens: n, outputTokens: n + 1, requestsPerDay: 1, daysPerMonth: 1 });
    const many = calculateCost(rates, { inputTokens: n, outputTokens: n + 1, requestsPerDay: n, daysPerMonth: 1 });
    assert.equal(many.monthlyUnits, one.monthlyUnits * BigInt(n));
  }
});
test("catalog integrity", () => {
  const price = z.number().finite().nonnegative(), rates = z.object({ input: price, output: price, cachedInput: price.nullable() });
  const limit = z.number().int().positive().nullable();
  const hosts = ["platform.claude.com", "developers.openai.com", "ai.google.dev", "api-docs.deepseek.com", "docs.x.ai", "docs.mistral.ai"];
  const model = z.object({ id: z.string().regex(/^[a-z0-9.-]+$/), provider: z.enum(["Anthropic", "OpenAI", "Google", "DeepSeek", "xAI", "Mistral"]),
    inputPricePerMillion: price.nullable(), outputPricePerMillion: price.nullable(), cachedInputPricePerMillion: price.nullable(),
    contextWindow: limit, maxOutputTokens: limit, maxInputTokens: limit,
    capabilities: z.object({ vision: z.boolean().nullable(), tools: z.boolean().nullable(), structuredOutput: z.boolean().nullable() }).strict(),
    pricingSource: z.string().url().refine((u) => u.startsWith("https://") && hosts.includes(new URL(u).hostname)),
    pricingVerifiedAt: z.string().date().nullable(), pricingStatus: z.enum(["verified", "sample", "unavailable"]), batch: rates.nullable(),
    priceChanges: z.array(z.object({ from: z.string().date(), rates, batch: rates.nullable() })), isActive: z.boolean() });
  z.array(model).parse(catalog.models);
  assert.equal(new Set(catalog.models.map((m) => m.id)).size, catalog.models.length);
  assert.ok(catalog.version);
});
