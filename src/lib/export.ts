import type { Analysis, Evaluated } from "./recommendation-engine";

export function csvCell(v: unknown): string {
  let s = v === null || v === undefined ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s) && typeof v === "string") s = "'" + s; // stop spreadsheet formula injection
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export function toCsv(rows: Evaluated[]): string {
  const head = ["provider", "model", "eligible", "cost_per_request_usd", "daily_usd", "monthly_usd", "annual_usd", "score", "notes"];
  const body = rows.map((e) => [e.model.provider, e.model.name, e.eligible ? "yes" : "no", e.cost?.perRequest, e.cost?.daily,
    e.cost?.monthly, e.cost?.annual, e.score === null ? null : Math.round(e.score * 10) / 10, [...e.reasons, ...e.warnings].join("; ")]);
  return [head, ...body].map((r) => r.map(csvCell).join(",")).join("\n");
}
export const toJson = (a: Analysis) => JSON.stringify(a, (_k, v) => (typeof v === "bigint" ? v.toString() : v), 2);
