import { z } from "zod";

const int = (label: string, min: number, max: number) =>
  z.number({ invalid_type_error: `${label}: enter a number`, required_error: `${label} is required` })
    .int(`${label} must be a whole number`).min(min, `${label} must be at least ${min}`).max(max, `${label} must be at most ${max.toLocaleString("en-US")}`);
export const PROVIDERS = ["Anthropic", "OpenAI", "Google", "DeepSeek", "xAI", "Mistral"] as const;
export const CAPABILITIES = ["vision", "tools", "structuredOutput"] as const;
export const CATEGORIES = ["General conversation", "Coding and debugging", "Mathematical reasoning", "Summarization", "Translation",
  "Content generation", "Data extraction", "Classification", "Document analysis", "Custom workload"] as const;

const text = (max: number, message: string) => z.string().max(max, message).refine((s) => !/\p{Surrogate}/u.test(s), "Invalid Unicode");
// Lists are capped before any work is done, then de-duplicated.
const list = <T extends z.ZodTypeAny>(item: T, max: number) => z.array(item).max(max, "Too many entries").transform((a) => [...new Set<z.infer<T>>(a)]);

export const workloadSchema = z.object({
  name: z.string().trim().min(1, "Give the workload a name").max(80).refine((s) => !/\p{Surrogate}/u.test(s), "Invalid Unicode"),
  prompt: text(200_000, "Prompt is too long"),
  category: z.enum(CATEGORIES),
  inputTokens: int("Input tokens", 0, 10_000_000),
  outputTokens: int("Output tokens", 0, 2_000_000),
  cachedTokens: int("Cached tokens", 0, 10_000_000),
  requestsPerDay: int("Requests per day", 0, 100_000_000_000),
  daysPerMonth: int("Operating days", 1, 31),
  budget: z.number().finite().min(0, "Budget cannot be negative").max(1e15).nullable(),
  preference: z.enum(["cost", "balanced", "quality", "latency"]),
  providers: list(z.enum(PROVIDERS), 6),
  modelIds: list(z.string().max(80), 100),
  requiredContext: int("Required context", 0, 10_000_000),
  requiredOutput: int("Required output", 0, 2_000_000),
  capabilities: list(z.enum(CAPABILITIES), 3),
  batch: z.boolean(),
  includeUnverified: z.boolean(),
  baselineId: z.string().max(80).nullable(),
}).strict().superRefine((w, ctx) => {
  if (w.cachedTokens > w.inputTokens) ctx.addIssue({ code: "custom", path: ["cachedTokens"], message: "Cached tokens cannot exceed input tokens" });
});

export function fieldErrors(w: unknown): Record<string, string> {
  const r = workloadSchema.safeParse(w);
  const out: Record<string, string> = {};
  if (!r.success) for (const i of r.error.issues) out[String(i.path[0])] ??= i.message;
  return out;
}
