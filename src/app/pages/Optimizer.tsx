import { useMemo, useState } from "react";
import { BudgetChart, CostChart, ProjectionChart, SavingsChart, SplitChart } from "../../components/charts";
import { Card, Empty, Head, Metric } from "../../components/ui";
import { priceFor } from "../../lib/cost-engine";
import { toCsv, toJson } from "../../lib/export";
import { suggestions } from "../../lib/optimization-engine";
import { analyze, type Analysis } from "../../lib/recommendation-engine";
import { estimateTokens } from "../../lib/token-estimator";
import { CAPABILITIES, CATEGORIES, PROVIDERS, fieldErrors } from "../../lib/validators";
import { usd } from "../../lib/utils";
import { catalogVersion, models } from "../../services/model.service";
import type { Workload } from "../../types";
import { DEFAULTS, EXAMPLE, saveFile, slug, useApp } from "../state";

export const CAP = { vision: "Vision", tools: "Tool calling", structuredOutput: "Structured output" } as const;

function Num({ label, k, w, errors, onChange, optional }: { label: string; k: keyof Workload; w: Workload; errors: Record<string, string>; onChange: (p: Partial<Workload>) => void; optional?: boolean }) {
  const v = w[k] as number | null;
  return (
    <label className="field"><span>{label}</span>
      <input type="number" inputMode="decimal" min="0" id={`f-${k}`} value={v === null || Number.isNaN(v) ? "" : v} aria-invalid={!!errors[k]}
        onChange={(e) => onChange({ [k]: e.target.value === "" ? (optional ? null : NaN) : Number(e.target.value) })} />
      {errors[k] && <em role="alert">{errors[k]}</em>}
    </label>
  );
}

export function Results({ a, w }: { a: Analysis; w: Workload }) {
  const rec = a.recommended;
  const { toast } = useApp();
  return (
    <div className="stack" id="results">
      <Card title={rec ? "Recommended model" : "No matching model"}>
        {rec ? <>
          <a className="big" href={`#model-${slug(rec.model.id)}`}>{rec.model.name}</a>
          <p className="muted">{rec.model.provider}. {a.explanation}</p>
          {a.tradeoffs.length > 0 && <ul className="notes">{a.tradeoffs.map((t) => <li key={t}>{t}</li>)}</ul>}
        </> : <><p>{a.explanation}</p><ul className="notes">{a.adjustments.map((t) => <li key={t}>{t}</li>)}</ul></>}
      </Card>
      {rec && <div className="metrics">
        <Metric label="Per request" value={usd(rec.cost!.perRequest)} />
        <Metric label="Per day" value={usd(rec.cost!.daily)} />
        <Metric label="Per month" value={usd(rec.cost!.monthly)} />
        <Metric label="Per year" value={usd(rec.cost!.annual)} hint="Month × 12 at today's rates" />
        <Metric label="Budget used" value={a.budgetPercent === null ? "No budget" : `${a.budgetPercent.toFixed(1)}%`} />
        <Metric label="Monthly savings" value={a.savings ? usd(a.savings.absolute) : "No baseline"} hint={a.baseline ? `vs ${a.baseline.model.name}` : undefined} />
        <Metric label="Eligible" value={a.ranked.length} />
        <Metric label="Excluded" value={a.excluded.length} />
      </div>}
      {a.alternatives.length > 0 && <Card title="Alternatives">
        <ul className="list">{a.alternatives.map((e) => <li key={e.model.id}><a href={`#model-${slug(e.model.id)}`}>{e.model.name}</a><span className="mono">{usd(e.cost!.monthly)}/mo</span></li>)}</ul>
      </Card>}
      <div className="grid2"><CostChart a={a} /><SplitChart a={a} /><ProjectionChart a={a} w={w} /><BudgetChart a={a} w={w} /><SavingsChart a={a} />
        <Card title="Optimization suggestions">
          {suggestions(a, w).length ? <ul className="list">{suggestions(a, w).map((s) => <li key={s.title}><div><strong>{s.title}</strong><div className="muted">{s.detail}</div></div><span className="mono">-{usd(s.monthlySaving)}/mo</span></li>)}</ul>
            : <Empty title="No further savings found" />}
        </Card>
      </div>
      <Card title="All eligible models" action={<div className="row">
        <button onClick={() => saveFile("tokenpilot-analysis.csv", toCsv([...a.ranked, ...a.excluded]), toast)}>Export CSV</button>
        <button onClick={() => saveFile("tokenpilot-analysis.json", toJson(a), toast)}>Export JSON</button></div>}>
        <div className="scroll"><table><thead><tr><th>Model</th><th>Per request</th><th>Monthly</th><th>Score</th></tr></thead>
          <tbody>{a.ranked.map((e) => <tr key={e.model.id}><td><a href={`#model-${slug(e.model.id)}`}>{e.model.name}</a></td><td>{usd(e.cost!.perRequest)}</td><td>{usd(e.cost!.monthly)}</td><td>{e.score!.toFixed(1)}</td></tr>)}</tbody></table></div>
        <details><summary>Excluded models and reasons ({a.excluded.length})</summary><ul className="notes">{a.excluded.map((e) => <li key={e.model.id}><strong>{e.model.name}</strong>: {e.reasons.join("; ")}</li>)}</ul></details>
        <details><summary>Data limitations</summary><ul className="notes">{a.limitations.map((t) => <li key={t}>{t}</li>)}</ul></details>
      </Card>
    </div>
  );
}

export function Optimizer() {
  const { state, set, toast } = useApp();
  const w: Workload = { ...DEFAULTS, ...state.draft };
  const [tried, setTried] = useState(false);
  const change = (p: Partial<Workload>) => set({ draft: { ...w, ...p } });
  const errors = fieldErrors(w);
  const shown = tried ? errors : Object.fromEntries(Object.entries(errors).filter(([k]) => k !== "name"));
  const a = useMemo(() => (state.last ? analyze(models, state.last, state.scores) : null), [state.last, state.scores]);
  const stale = state.last && JSON.stringify(state.last) !== JSON.stringify(w);
  const est = estimateTokens(w.prompt);
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const submit = (ev: React.FormEvent) => {
    ev.preventDefault(); setTried(true);
    if (Object.keys(errors).length) { toast("Fix the highlighted fields first."); return; }
    set({ last: w, draft: w });
    setTimeout(() => document.getElementById("results")?.scrollIntoView({ behavior: "smooth" }), 50);
  };
  const saveAnalysis = () => {
    if (!state.last || !a) return;
    const r = a.recommended, card = r && priceFor(r.model, state.last, state.last.batch, a.date);
    const snapshot = r && card ? { date: a.date, catalogVersion, modelId: r.model.id, rates: card.rates, perRequest: card.cost.perRequest } : null;
    set({ history: [{ snapshot, id: String(Date.now()), savedAt: new Date().toISOString(), workload: state.last, model: a.recommended?.model.name ?? null, monthly: a.recommended?.cost!.monthly ?? null }, ...state.history].slice(0, 100) });
    toast("Saved to History.");
  };
  const P = { w, errors: shown, onChange: change };
  return (
    <>
      <Head title="Cost Optimizer" text="Describe the workload and get the cheapest model that meets it.">
        <button onClick={() => { set({ draft: EXAMPLE }); setTried(false); }}>Load example</button>
        <button onClick={() => { set({ draft: null, last: null }); setTried(false); }}>Reset</button>
      </Head>
      <form onSubmit={submit} noValidate className="stack">
        <Card title="Workload">
          <div className="form">
            <label className="field"><span>Workload name</span><input id="f-name" value={w.name} onChange={(e) => change({ name: e.target.value })} aria-invalid={!!shown.name} />{shown.name && <em role="alert">{shown.name}</em>}</label>
            <label className="field"><span>Task category</span><select value={w.category} onChange={(e) => change({ category: e.target.value })}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></label>
            <label className="field wide"><span>Prompt or task description</span><textarea id="f-prompt" rows={4} value={w.prompt} onChange={(e) => change({ prompt: e.target.value })} placeholder="Paste a typical prompt. It is never sent or saved." /></label>
            <div className="wide estimate">
              <span>{est.characters.toLocaleString()} characters · {est.words.toLocaleString()} words · about {est.tokens.toLocaleString()} tokens</span>
              <button type="button" disabled={!est.tokens} onClick={() => change({ inputTokens: est.tokens, cachedTokens: Math.min(w.cachedTokens || 0, est.tokens) })}>Use as input tokens</button>
              <details><summary>How this is estimated</summary><p>{est.method} {est.limitations}</p></details>
            </div>
            <Num label="Input tokens per request" k="inputTokens" {...P} />
            <Num label="Expected output tokens" k="outputTokens" {...P} />
            <Num label="Requests per day" k="requestsPerDay" {...P} />
            <Num label="Operating days per month" k="daysPerMonth" {...P} />
            <Num label="Monthly budget in USD (optional)" k="budget" optional {...P} />
            <label className="field"><span>Optimize for</span><select value={w.preference} onChange={(e) => change({ preference: e.target.value as Workload["preference"] })}>
              <option value="cost">Lowest cost</option><option value="balanced">Balanced</option><option value="quality">Highest quality</option><option value="latency">Lowest latency</option></select>
              {w.preference !== "cost" && <small>Needs your own quality or speed scores (Settings). Otherwise ranks on cost.</small>}</label>
          </div>
          <details className="advanced"><summary>Advanced configuration</summary>
            <div className="form">
              <Num label="Required context tokens" k="requiredContext" {...P} />
              <Num label="Required output capacity" k="requiredOutput" {...P} />
              <Num label="Cached input tokens" k="cachedTokens" {...P} />
              <label className="field"><span>Baseline for savings</span><select value={w.baselineId ?? ""} onChange={(e) => change({ baselineId: e.target.value || null })}><option value="">None</option>{models.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
              <fieldset className="wide"><legend>Providers (none ticked means all)</legend>{PROVIDERS.map((p) => <label key={p} className="check"><input type="checkbox" checked={w.providers.includes(p)} onChange={() => change({ providers: toggle(w.providers, p) })} />{p}</label>)}</fieldset>
              <fieldset className="wide"><legend>Required capabilities</legend>{CAPABILITIES.map((c) => <label key={c} className="check"><input type="checkbox" checked={w.capabilities.includes(c)} onChange={() => change({ capabilities: toggle(w.capabilities, c) })} />{CAP[c]}</label>)}</fieldset>
              <details className="wide"><summary>Limit to specific models ({w.modelIds.length || "all"})</summary><fieldset>{models.filter((m) => m.isActive).map((m) => <label key={m.id} className="check"><input type="checkbox" checked={w.modelIds.includes(m.id)} onChange={() => change({ modelIds: toggle(w.modelIds, m.id) })} />{m.name}</label>)}</fieldset></details>
              <label className="check wide"><input type="checkbox" checked={w.batch} onChange={(e) => change({ batch: e.target.checked })} />Use batch pricing where verified</label>
              <label className="check wide"><input type="checkbox" checked={w.includeUnverified} onChange={(e) => change({ includeUnverified: e.target.checked })} />Include models with unverified limits or capabilities (flagged in results)</label>
            </div>
          </details>
          <div className="row end"><button type="submit" className="primary">Analyze workload</button></div>
        </Card>
      </form>
      {a && state.last ? <>
        <div className="row spread">{stale ? <p className="warn-text">Inputs changed. Analyze again to update results.</p> : <p className="muted">Results for “{state.last.name}”</p>}<button onClick={saveAnalysis}>Save analysis</button></div>
        <Results a={a} w={state.last} />
      </> : <Empty title="No analysis yet"><span>Fill in the workload and select Analyze workload.</span></Empty>}
    </>
  );
}
