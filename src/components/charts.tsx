import { priceFor } from "../lib/cost-engine";
import type { Analysis } from "../lib/recommendation-engine";
import type { Workload } from "../types";
import { compact, usd } from "../lib/utils";
import { Card, Empty } from "./ui";

interface Bar { label: string; parts: { name: string; value: number; tone: string }[]; text: string }

function Table({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <details><summary>Data table</summary><div className="scroll"><table>
      <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
    </table></div></details>
  );
}
function Bars({ bars, axis }: { bars: Bar[]; axis: string }) {
  const max = Math.max(0, ...bars.map((b) => b.parts.reduce((s, p) => s + Math.abs(p.value), 0)));
  return (
    <div className="bars">
      {bars.map((b) => (
        <div className="bar-row" key={b.label}>
          <div className="bar-label"><span>{b.label}</span><span className="mono">{b.text}</span></div>
          <div className="track">{b.parts.map((p) => (
            <i key={p.name} className={p.tone} style={{ width: `${max ? (Math.abs(p.value) / max) * 100 : 0}%` }} title={`${b.label}, ${p.name}: ${usd(p.value)}`} />
          ))}</div>
        </div>
      ))}
      <div className="axis"><span>$0</span><span>{axis}</span><span>{usd(max)}</span></div>
    </div>
  );
}

export function CostChart({ a }: { a: Analysis }) {
  const rows = a.ranked.map((e) => ({ name: e.model.name, v: e.cost!.monthly })).sort((x, y) => x.v - y.v);
  return (
    <Card title="Monthly cost comparison">
      {!rows.length ? <Empty title="No eligible models" /> : <>
        <Bars axis="USD per month" bars={rows.slice(0, 8).map((r) => ({ label: r.name, text: usd(r.v), parts: [{ name: "monthly", value: r.v, tone: "t1" }] }))} />
        {rows.length > 8 && <p className="muted">Showing the 8 cheapest of {rows.length}. The table lists all.</p>}
        <Table head={["Model", "Monthly"]} rows={rows.map((r) => [r.name, usd(r.v)])} />
      </>}
    </Card>
  );
}
export function SplitChart({ a }: { a: Analysis }) {
  const rows = a.ranked.slice(0, 5);
  return (
    <Card title="Input and output spend per month">
      {!rows.length ? <Empty title="No eligible models" /> : <>
        <div className="legend"><span><i className="t1" />Input</span><span><i className="t2" />Output</span></div>
        <Bars axis="USD per month" bars={rows.map((e) => ({ label: e.model.name, text: usd(e.cost!.monthly), parts: [
          { name: "input", value: e.cost!.monthlyInput, tone: "t1" }, { name: "output", value: e.cost!.monthlyOutput, tone: "t2" }] }))} />
        <Table head={["Model", "Input", "Output"]} rows={rows.map((e) => [e.model.name, usd(e.cost!.monthlyInput), usd(e.cost!.monthlyOutput)])} />
      </>}
    </Card>
  );
}
export function ProjectionChart({ a, w }: { a: Analysis; w: Workload }) {
  const series = a.ranked.slice(0, 3);
  const mults = [0.25, 0.5, 1, 2, 4, 10];
  const base = w.requestsPerDay || 1000;
  const xs = mults.map((m) => Math.min(1e11, Math.max(1, Math.round(base * m))));
  const data = series.map((e) => xs.map((x) => priceFor(e.model, { ...w, requestsPerDay: x }, w.batch, a.date)!.cost.monthly));
  const max = Math.max(0, ...data.flat());
  const px = (i: number) => 56 + (i * 250) / (xs.length - 1), py = (v: number) => 160 - (max ? (v / max) * 140 : 0);
  return (
    <Card title="Cost across request volumes">
      {!series.length ? <Empty title="No eligible models" /> : <>
        <svg viewBox="0 0 320 200" role="img" aria-label="Monthly cost by requests per day for the top ranked models">
          {[0, 0.5, 1].map((f) => <g key={f}><line x1="56" x2="306" y1={py(max * f)} y2={py(max * f)} className="grid" /><text x="52" y={py(max * f) + 3} textAnchor="end">{usd(max * f)}</text></g>)}
          {xs.map((x, i) => <text key={i} x={px(i)} y="174" textAnchor="middle">{compact(x)}</text>)}
          <text x="181" y="192" textAnchor="middle">Requests per day (USD per month)</text>
          {data.map((d, s) => <g key={s} className={`s${s + 1}`}>
            <polyline points={d.map((v, i) => `${px(i)},${py(v)}`).join(" ")} />
            {d.map((v, i) => <circle key={i} cx={px(i)} cy={py(v)} r="3"><title>{`${series[s]!.model.name}: ${usd(v)} a month at ${xs[i]!.toLocaleString("en-US")} requests a day`}</title></circle>)}
          </g>)}
        </svg>
        <div className="legend">{series.map((e, i) => <span key={e.model.id}><i className={`t${i + 1}`} />{e.model.name}</span>)}</div>
        <Table head={["Requests/day", ...series.map((e) => e.model.name)]} rows={xs.map((x, i) => [x.toLocaleString("en-US"), ...data.map((d) => usd(d[i]))])} />
      </>}
    </Card>
  );
}
export function BudgetChart({ a, w }: { a: Analysis; w: Workload }) {
  const p = a.budgetPercent;
  return (
    <Card title="Budget utilization">
      {p === null ? <Empty title="No budget set"><span>Add a monthly budget above zero to see utilization.</span></Empty> : <>
        <div className="big mono">{p < 0.1 && p > 0 ? "<0.1" : p.toFixed(1)}%</div>
        <div className="track tall" role="meter" aria-valuenow={p} aria-valuemin={0} aria-valuemax={100} aria-label="Budget used">
          <i className={p > 100 ? "bad" : p > 80 ? "warn" : "good"} style={{ width: `${Math.min(100, p)}%` }} /></div>
        <p className="muted">{usd(a.recommended!.cost!.monthly)} of {usd(w.budget)} a month. {p > 100 ? "Over budget." : "Within budget."}</p>
      </>}
    </Card>
  );
}
export function SavingsChart({ a }: { a: Analysis }) {
  return (
    <Card title="Savings against baseline">
      {!a.savings || !a.baseline ? <Empty title="No comparison"><span>Choose a baseline model and get at least one eligible model.</span></Empty> : <>
        <Bars axis="USD per month" bars={[a.baseline, a.recommended!].map((e, i) => ({
          label: `${i ? "Recommended" : "Baseline"}: ${e.model.name}`, text: usd(e.cost!.monthly), parts: [{ name: "monthly", value: e.cost!.monthly, tone: i ? "t1" : "t3" }] }))} />
        <p>{a.savings.absolute >= 0 ? "Saves" : "Costs an extra"} <strong>{usd(Math.abs(a.savings.absolute))}</strong> a month
          {a.savings.percent !== null && ` (${Math.abs(a.savings.percent).toFixed(1)}%)`}.</p>
      </>}
    </Card>
  );
}
