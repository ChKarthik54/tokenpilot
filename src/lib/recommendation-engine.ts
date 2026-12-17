import type { LLMModel, Preference, UserScores, Workload } from "../types";
import { budgetUse, priceFor, savings, type Cost } from "./cost-engine";

export const WEIGHTS: Record<Preference, { cost: number; quality: number; speed: number }> = {
  cost: { cost: 1, quality: 0, speed: 0 },
  balanced: { cost: 0.45, quality: 0.4, speed: 0.15 },
  quality: { cost: 0.15, quality: 0.7, speed: 0.15 },
  latency: { cost: 0.2, quality: 0.2, speed: 0.6 },
};
const CAP_LABEL = { vision: "vision", tools: "tool calling", structuredOutput: "structured output" } as const;

export interface Evaluated {
  model: LLMModel; cost: Cost | null; eligible: boolean; reasons: string[]; warnings: string[];
  score: number | null; costScore: number | null;
}
export interface Analysis {
  ranked: Evaluated[]; excluded: Evaluated[]; recommended: Evaluated | null; alternatives: Evaluated[];
  baseline: Evaluated | null; savings: { absolute: number; percent: number | null } | null;
  budgetPercent: number | null; usedWeights: { cost: number; quality: number; speed: number };
  limitations: string[]; explanation: string; tradeoffs: string[]; adjustments: string[]; date: string;
}

export function evaluate(m: LLMModel, w: Workload, date: string): Evaluated {
  const reasons: string[] = [], warnings: string[] = [];
  const unverified = (msg: string) => (w.includeUnverified ? warnings : reasons).push(msg);
  if (!m.isActive) reasons.push("Model is inactive or deprecated");
  if (w.providers.length && !w.providers.includes(m.provider)) reasons.push("Provider not selected");
  if (w.modelIds.length && !w.modelIds.includes(m.id)) reasons.push("Model not selected");
  for (const c of w.capabilities) {
    if (m.capabilities[c] === false) reasons.push(`Does not support ${CAP_LABEL[c]}`);
    else if (m.capabilities[c] === null) unverified(`Support for ${CAP_LABEL[c]} is not verified`);
  }
  const output = Math.max(w.outputTokens, w.requiredOutput);
  const needed = m.contextMode === "combined"
    ? Math.max(w.requiredContext, w.inputTokens + output) : Math.max(w.requiredContext, w.inputTokens);
  if (m.contextWindow === null) unverified("Context window is not verified");
  else if (needed > m.contextWindow) reasons.push(`Needs ${needed.toLocaleString("en-US")} context tokens; limit is ${m.contextWindow.toLocaleString("en-US")}`);
  if (m.maxInputTokens !== null && w.inputTokens > m.maxInputTokens) reasons.push(`Input exceeds the ${m.maxInputTokens.toLocaleString("en-US")} token input limit`);
  if (m.maxOutputTokens === null) unverified("Maximum output is not verified");
  else if (output > m.maxOutputTokens) reasons.push(`Needs ${output.toLocaleString("en-US")} output tokens; limit is ${m.maxOutputTokens.toLocaleString("en-US")}`);

  const card = priceFor(m, w, w.batch, date);
  let cost: Cost | null = null;
  if (!card) reasons.push("Pricing is unavailable");
  else {
    cost = card.cost;
    if (w.batch && !card.batchApplied) warnings.push(card.batchDearer ? "Standard price with caching is cheaper than batch here, so it is used" : "No verified batch rate: standard price used");
    if (w.cachedTokens > 0 && !cost.cacheApplied) warnings.push("No verified cached rate here: cached tokens billed at the input price");
    if (card.longApplied) warnings.push("Long-prompt rates apply");
    const next = m.priceChanges.find((c) => c.from > date);
    if (next) warnings.push(`Price changes on ${next.from}`);
  }
  return { model: m, cost, eligible: reasons.length === 0, reasons, warnings, score: null, costScore: null };
}

const byCost = (a: Evaluated, b: Evaluated) => {
  const x = a.cost!.monthlyUnits, y = b.cost!.monthlyUnits;
  if (x !== y) return x < y ? -1 : 1;
  // Equal monthly totals (for example zero volume): compare one request.
  return a.cost!.perRequest - b.cost!.perRequest || a.model.id.localeCompare(b.model.id);
};

export function analyze(models: LLMModel[], w: Workload, scores: UserScores = {}, date = new Date().toISOString().slice(0, 10)): Analysis {
  const all = models.map((m) => evaluate(m, w, date));
  const eligible = all.filter((e) => e.eligible);
  const excluded = all.filter((e) => !e.eligible);
  const limitations: string[] = [
    "Prices are list prices from provider pages; taxes, discounts, tool fees and cache-write or storage charges are excluded.",
    "Token counts are applied identically to every model, although tokenizers differ.",
  ];

  // A score dimension is used only if every eligible model has a user-supplied value.
  const weights = { ...WEIGHTS[w.preference] };
  for (const dim of ["quality", "speed"] as const) {
    if (weights[dim] > 0 && !(eligible.length && eligible.every((e) => Number.isFinite(scores[e.model.id]?.[dim])))) {
      weights[dim] = 0;
      limitations.push(`No ${dim} scores for every eligible model, so ${dim} is left out of the ranking. Add your own scores in Settings.`);
    }
  }
  const total = weights.cost + weights.quality + weights.speed;
  (Object.keys(weights) as (keyof typeof weights)[]).forEach((k) => (weights[k] /= total));

  const costs = eligible.map((e) => e.cost!.perRequest);
  const min = Math.min(...costs), max = Math.max(...costs);
  for (const e of eligible) {
    e.costScore = max === min ? 100 : (100 * (max - e.cost!.perRequest)) / (max - min);
    e.score = e.costScore * weights.cost
      + (weights.quality ? scores[e.model.id]!.quality! * weights.quality : 0)
      + (weights.speed ? scores[e.model.id]!.speed! * weights.speed : 0);
  }
  const ranked = [...eligible].sort((a, b) => (Math.abs(b.score! - a.score!) > 1e-9 ? b.score! - a.score! : byCost(a, b)));
  const recommended = ranked[0] ?? null;
  const baseline = all.find((e) => e.model.id === w.baselineId && e.cost) ?? null;
  const onlyCost = weights.cost === 1;

  const tradeoffs: string[] = [];
  if (recommended) {
    if (onlyCost) tradeoffs.push("Ranked on price alone. Test output quality on your own prompts before switching.");
    const cheapest = [...eligible].sort(byCost)[0]!;
    if (cheapest !== recommended) tradeoffs.push(`${cheapest.model.name} is cheaper but scores lower.`);
    tradeoffs.push(...recommended.warnings);
    if (baseline && !baseline.eligible) limitations.push(`The baseline ${baseline.model.name} does not meet the requirements: ${baseline.reasons.join("; ")}.`);
  }
  const adjustments: string[] = [];
  if (!recommended) {
    const has = (s: string) => excluded.some((e) => e.reasons.some((r) => r.includes(s)));
    if (has("not verified")) adjustments.push("Allow models with unverified limits or capabilities.");
    if (has("context") || has("input limit")) adjustments.push("Reduce input tokens or required context, for example by splitting the document.");
    if (has("output tokens")) adjustments.push("Lower the required output length.");
    if (has("not selected")) adjustments.push("Select more providers or models.");
    if (has("Does not support")) adjustments.push("Remove a required capability.");
  }
  const explanation = !recommended
    ? "No model meets every mandatory requirement. Nothing was relaxed automatically."
    : `${recommended.model.name} meets every requirement you set and has the ${onlyCost ? "lowest estimated cost" : "highest weighted score"} of ${ranked.length} eligible model${ranked.length === 1 ? "" : "s"}.`;

  return {
    ranked, excluded, recommended, alternatives: ranked.slice(1, 4), baseline,
    savings: recommended && baseline ? savings(baseline.cost!.monthly, recommended.cost!.monthly) : null,
    budgetPercent: recommended ? budgetUse(recommended.cost!.monthly, w.budget) : null,
    usedWeights: weights, limitations, explanation, tradeoffs, adjustments, date,
  };
}
