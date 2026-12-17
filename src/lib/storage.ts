import { z } from "zod";
import type { Rates, UserScores, Workload } from "../types";
import { CAPABILITIES, PROVIDERS, workloadSchema } from "./validators";

export interface Snapshot { date: string; catalogVersion: string; modelId: string; rates: Rates; perRequest: number }
export interface Saved { id: string; savedAt: string; workload: Workload; model: string | null; monthly: number | null; snapshot?: Snapshot | null }
export interface State { version: 1; draft: Workload | null; last: Workload | null; history: Saved[]; scores: UserScores; theme: "dark" | "light"; compare: string[] }
export const KEY = "tokenpilot.v1";
export const emptyState = (): State => ({ version: 1, draft: null, last: null, history: [], scores: {}, theme: "dark", compare: [] });
type Store = Pick<Storage, "getItem" | "setItem">;

// Stored data is untrusted: every field is checked on its own, so one bad value cannot break a page.
const price = z.number().finite().min(0);
const snapshot = z.object({ date: z.string(), catalogVersion: z.string(), modelId: z.string(),
  rates: z.object({ input: price, output: price, cachedInput: price.nullable() }), perRequest: price });
const saved = z.object({ id: z.string(), savedAt: z.string(), workload: workloadSchema, model: z.string().nullable(),
  monthly: price.nullable(), snapshot: snapshot.nullable().catch(null).optional() });
const score = z.number().finite().min(0).max(100).optional().catch(undefined);
const scoreEntry = z.object({ quality: score, speed: score });
const num = z.number().finite().nullable(), str = z.string(), bool = z.boolean();
const DRAFT: Record<keyof Workload, z.ZodTypeAny> = {
  name: str, prompt: str, category: str, inputTokens: num, outputTokens: num, cachedTokens: num, requestsPerDay: num,
  daysPerMonth: num, budget: num, preference: z.enum(["cost", "balanced", "quality", "latency"]),
  providers: z.array(z.enum(PROVIDERS)), modelIds: z.array(str), requiredContext: num, requiredOutput: num,
  capabilities: z.array(z.enum(CAPABILITIES)), batch: bool, includeUnverified: bool, baselineId: str.nullable(),
};
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

export function load(store: Store | null): State {
  try {
    const raw: unknown = JSON.parse(store?.getItem(KEY) ?? "null");
    if (!isObject(raw) || raw.version !== 1) return emptyState();
    const out = emptyState();
    const last = workloadSchema.safeParse(raw.last);
    if (last.success) out.last = last.data as Workload;
    if (isObject(raw.draft)) {
      const draft: Record<string, unknown> = {};
      for (const [k, schema] of Object.entries(DRAFT)) {
        const r = schema.safeParse(raw.draft[k]);
        if (r.success) draft[k] = r.data;
      }
      out.draft = draft as unknown as Workload; // partial drafts are merged over defaults by the UI
    }
    if (Array.isArray(raw.history)) out.history = raw.history.flatMap((h) => { const r = saved.safeParse(h); return r.success ? [r.data as Saved] : []; }).slice(0, 100);
    if (isObject(raw.scores)) for (const [id, v] of Object.entries(raw.scores)) {
      const r = scoreEntry.safeParse(v);
      if (r.success && id !== "__proto__") out.scores[id] = r.data;
    }
    if (Array.isArray(raw.compare)) out.compare = raw.compare.filter((x): x is string => typeof x === "string");
    if (raw.theme === "light") out.theme = "light";
    return out;
  } catch { return emptyState(); }
}

/** Prompt text can be sensitive, so it is never written to the browser's storage. */
export function withoutPrompts(s: State): State {
  const strip = (w: Workload | null) => (w ? { ...w, prompt: "" } : null);
  return { ...s, draft: strip(s.draft), last: strip(s.last), history: s.history.map((h) => ({ ...h, workload: strip(h.workload)! })) };
}
export function save(store: Store | null, s: State): boolean {
  try { if (!store) return false; store.setItem(KEY, JSON.stringify(withoutPrompts(s))); return true; } catch { return false; }
}
