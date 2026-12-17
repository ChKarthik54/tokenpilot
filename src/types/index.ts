export type Provider = "Anthropic" | "OpenAI" | "Google" | "DeepSeek" | "xAI" | "Mistral";
export type Capability = "vision" | "tools" | "structuredOutput";
export interface Rates { input: number; output: number; cachedInput: number | null }
export interface LLMModel {
  id: string; provider: Provider; name: string; description: string;
  inputPricePerMillion: number | null; outputPricePerMillion: number | null; cachedInputPricePerMillion: number | null;
  contextWindow: number | null; maxOutputTokens: number | null; maxInputTokens: number | null;
  /** "combined": input + output share the window. "input": the window limits input only. */
  contextMode: "combined" | "input";
  /** true = documented, false = documented as unsupported, null = not verified */
  capabilities: Record<Capability, boolean | null>;
  supportedTasks: string[];
  qualityScore: number | null; speedScore: number | null; scoringMethodology: string | null;
  pricingSource: string; pricingVerifiedAt: string | null; pricingStatus: "verified" | "sample" | "unavailable";
  batch: Rates | null;
  longContext: { threshold: number; inclusive: boolean; rates: Rates; batch: Rates | null } | null;
  priceChanges: { from: string; rates: Rates; batch: Rates | null }[];
  pricingNotes: string[]; isActive: boolean;
}
export type Preference = "cost" | "balanced" | "quality" | "latency";
export interface Workload {
  name: string; prompt: string; category: string;
  inputTokens: number; outputTokens: number; cachedTokens: number;
  requestsPerDay: number; daysPerMonth: number; budget: number | null; preference: Preference;
  providers: Provider[]; modelIds: string[]; requiredContext: number; requiredOutput: number;
  capabilities: Capability[]; batch: boolean; includeUnverified: boolean; baselineId: string | null;
}
/** User-supplied scores from their own evaluations, 0-100. */
export type UserScores = Record<string, { quality?: number; speed?: number }>;
