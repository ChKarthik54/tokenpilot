import type { LLMModel, Workload } from "../types";
import { priceFor } from "./cost-engine";
import type { Analysis } from "./recommendation-engine";

export interface Suggestion { title: string; detail: string; monthlySaving: number }

/** What-if scenarios on the recommended model. Every figure is recalculated, not assumed. */
export function suggestions(a: Analysis, w: Workload): Suggestion[] {
  const rec = a.recommended;
  if (!rec?.cost) return [];
  const m: LLMModel = rec.model;
  const now = rec.cost.monthly;
  const run = (patch: Partial<Workload>) => {
    const next = { ...w, ...patch };
    return now - priceFor(m, next, next.batch, a.date)!.cost.monthly;
  };
  const out: Suggestion[] = [];
  const add = (title: string, detail: string, monthlySaving: number) => {
    if (monthlySaving > 0) out.push({ title, detail, monthlySaving });
  };
  if (!w.batch && m.batch) add("Use the batch API", "Applies if answers can wait; batch jobs are asynchronous.", run({ batch: true }));
  if (m.cachedInputPricePerMillion !== null && w.cachedTokens < w.inputTokens / 2)
    add("Cache the repeated prompt prefix", "Assumes half the input is served from cache. Cache-write charges are extra.", run({ cachedTokens: Math.floor(w.inputTokens / 2) }));
  const cachedAt = (tokens: number) => Math.min(w.cachedTokens, tokens);
  const inT = Math.floor(w.inputTokens * 0.8), outT = Math.floor(w.outputTokens * 0.8);
  add("Trim the prompt by 20%", "Remove repeated instructions, unused context and long examples.", run({ inputTokens: inT, cachedTokens: cachedAt(inT) }));
  add("Cap output 20% shorter", "Set a maximum output length and ask for concise answers.", run({ outputTokens: outT }));
  return out.sort((x, y) => y.monthlySaving - x.monthlySaving);
}
