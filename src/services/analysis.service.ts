import { analyze } from "../lib/recommendation-engine";
import { workloadSchema } from "../lib/validators";
import type { UserScores, Workload } from "../types";
import { getModel, models } from "./model.service";

export function runAnalysis(input: unknown, scores: UserScores = {}, date?: string) {
  const parsed = workloadSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, errors: parsed.error.issues.slice(0, 20).map((i) => ({ field: i.path.join("."), message: i.message })) };
  const w = parsed.data;
  const unknown = [...w.modelIds.map((id) => ["modelIds", id] as const), ...(w.baselineId ? [["baselineId", w.baselineId] as const] : [])].filter(([, id]) => !getModel(id));
  if (unknown.length) return { ok: false as const, errors: unknown.slice(0, 20).map(([field]) => ({ field, message: "Unknown model id" })) };
  return { ok: true as const, analysis: analyze(models, parsed.data as Workload, scores, date) };
}
