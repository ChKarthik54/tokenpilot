export function usd(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "Unknown";
  const a = Math.abs(v), sign = v < 0 ? "-" : "";
  if (a === 0) return "$0.00";
  if (a >= 1e6) return sign + "$" + new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 }).format(a);
  if (a >= 1) return sign + "$" + a.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (a < 1e-8) return sign + "<$0.00000001";
  const digits = Math.min(10, Math.max(2, 2 - Math.floor(Math.log10(a))));
  return sign + "$" + a.toFixed(digits).replace(/(\.\d\d\d*?)0+$/, "$1");
}
export const num = (v: number | null) => (v === null ? "Unknown" : v.toLocaleString("en-US"));
export const compact = (v: number | null) => (v === null ? "Unknown" : new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 }).format(v));
