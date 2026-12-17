import { useState } from "react";
import { Card, Empty, Head, Metric } from "../../components/ui";
import { calculateCost, ratesFor } from "../../lib/cost-engine";
import { CAPABILITIES, PROVIDERS } from "../../lib/validators";
import { compact, num, usd } from "../../lib/utils";
import { catalogVersion, models, verifiedAt } from "../../services/model.service";
import type { Capability, LLMModel } from "../../types";
import { slug, useApp } from "../state";
import { CAP } from "./Optimizer";

function CompareButton({ m }: { m: LLMModel }) {
  const { state, set } = useApp();
  const on = state.compare.includes(m.id);
  return <button aria-pressed={on} onClick={() => set({ compare: on ? state.compare.filter((x) => x !== m.id) : [...state.compare, m.id] })}>{on ? "✓ In comparison" : "Add to comparison"}</button>;
}

export function Models() {
  const { state } = useApp();
  const [f, setF] = useState({ q: "", provider: "", cap: "", pricing: "", sort: "name" });
  const up = (p: Partial<typeof f>) => setF({ ...f, ...p });
  const desc = (v: number | null) => (v === null ? -1 : v);
  const list = models.filter((m) => m.name.toLowerCase().includes(f.q.toLowerCase()) && (!f.provider || m.provider === f.provider)
    && (!f.cap || m.capabilities[f.cap as Capability] === true) && (!f.pricing || m.pricingStatus === f.pricing))
    .sort((a, b) => f.sort === "in" ? (a.inputPricePerMillion ?? Infinity) - (b.inputPricePerMillion ?? Infinity)
      : f.sort === "out" ? (a.outputPricePerMillion ?? Infinity) - (b.outputPricePerMillion ?? Infinity)
      : f.sort === "ctx" ? desc(b.contextWindow) - desc(a.contextWindow) : a.name.localeCompare(b.name));
  return (
    <>
      <Head title="Model Catalog" text={`${models.length} models, catalog ${catalogVersion}. Prices checked ${verifiedAt}.`}>
        {state.compare.length > 0 && <a className="button primary" href="#compare">Compare {state.compare.length}</a>}
      </Head>
      <Card>
        <div className="form">
          <label className="field wide"><span>Search by name</span><input id="search" type="search" value={f.q} onChange={(e) => up({ q: e.target.value })} /></label>
          <label className="field"><span>Provider</span><select value={f.provider} onChange={(e) => up({ provider: e.target.value })}><option value="">All</option>{PROVIDERS.map((p) => <option key={p}>{p}</option>)}</select></label>
          <label className="field"><span>Capability</span><select value={f.cap} onChange={(e) => up({ cap: e.target.value })}><option value="">Any</option>{CAPABILITIES.map((c) => <option key={c} value={c}>{CAP[c]}</option>)}</select></label>
          <label className="field"><span>Pricing</span><select value={f.pricing} onChange={(e) => up({ pricing: e.target.value })}><option value="">All</option><option value="verified">Verified</option><option value="sample">Sample</option><option value="unavailable">Unavailable</option></select></label>
          <label className="field"><span>Sort by</span><select value={f.sort} onChange={(e) => up({ sort: e.target.value })}><option value="name">Name</option><option value="in">Input price (low first)</option><option value="out">Output price (low first)</option><option value="ctx">Context (large first)</option></select></label>
        </div>
      </Card>
      {!list.length ? <Empty title="No models match"><button onClick={() => setF({ q: "", provider: "", cap: "", pricing: "", sort: "name" })}>Clear filters</button></Empty> :
        <div className="grid3">{list.map((m) => <article className="card model" key={m.id}>
          <div className="muted">{m.provider}{!m.isActive && <span className="badge">Deprecated</span>}</div>
          <h2><a href={`#model-${slug(m.id)}`}>{m.name}</a></h2>
          <dl><dt>Input /M</dt><dd>{usd(m.inputPricePerMillion)}</dd><dt>Output /M</dt><dd>{usd(m.outputPricePerMillion)}</dd><dt>Context</dt><dd>{compact(m.contextWindow)}</dd></dl>
          <div className="muted">Checked {m.pricingVerifiedAt} · <a href={m.pricingSource} target="_blank" rel="noreferrer">Official pricing</a></div>
          <CompareButton m={m} />
        </article>)}</div>}
    </>
  );
}

export function ModelPage({ id }: { id: string }) {
  const m = models.find((x) => slug(x.id) === id);
  const [u, setU] = useState({ inputTokens: 1000, outputTokens: 500, requestsPerDay: 1000, daysPerMonth: 30 });
  if (!m) return <Empty title="Model not found"><span>No model in the catalog matches this link.</span><a className="button" href="#models">Back to the catalog</a></Empty>;
  let cost = null, error = "";
  try { cost = calculateCost(ratesFor(m, u.inputTokens, false, new Date().toISOString().slice(0, 10))!.rates, u); } catch (e) { error = (e as Error).message; }
  return (
    <>
      <Head title={m.name} text={`${m.provider} · ${m.description}`}><CompareButton m={m} /></Head>
      <div className="metrics">
        <Metric label="Input /M" value={usd(m.inputPricePerMillion)} /><Metric label="Output /M" value={usd(m.outputPricePerMillion)} />
        <Metric label="Cached input /M" value={usd(m.cachedInputPricePerMillion)} /><Metric label="Context window" value={compact(m.contextWindow)} />
        <Metric label="Max output" value={compact(m.maxOutputTokens)} />
      </div>
      <div className="grid2">
        <Card title="Capabilities and data">
          <ul className="list">{CAPABILITIES.map((c) => <li key={c}><span>{CAP[c]}</span><span>{m.capabilities[c] === null ? "Not verified" : m.capabilities[c] ? "Supported" : "Not supported"}</span></li>)}
            <li><span>Workload categories</span><span>No provider data</span></li>
            <li><span>API identifier</span><span className="mono">{m.provider === "Mistral" ? "See provider docs" : m.id}</span></li>
            <li><span>Verified</span><span>{m.pricingVerifiedAt}</span></li></ul>
          <a href={m.pricingSource} target="_blank" rel="noreferrer">Official pricing documentation</a>
        </Card>
        <Card title="Pricing notes">
          <ul className="notes">
            {m.longContext && <li>Prompts {m.longContext.inclusive ? "of" : "over"} {num(m.longContext.threshold)} tokens{m.longContext.inclusive ? " or more" : ""}: {usd(m.longContext.rates.input)} in, {usd(m.longContext.rates.output)} out per million.</li>}
            {m.batch ? <li>Batch: {usd(m.batch.input)} in, {usd(m.batch.output)} out per million.</li> : <li>No verified batch price.</li>}
            {m.priceChanges.map((c) => <li key={c.from}>From {c.from}: {usd(c.rates.input)} in, {usd(c.rates.output)} out.</li>)}
            {m.pricingNotes.map((n) => <li key={n}>{n}</li>)}
          </ul>
        </Card>
      </div>
      <Card title="Cost simulation">
        <div className="form">{([["inputTokens", "Input tokens"], ["outputTokens", "Output tokens"], ["requestsPerDay", "Requests per day"], ["daysPerMonth", "Days per month"]] as const).map(([k, l]) =>
          <label className="field" key={k}><span>{l}</span><input id={`s-${k}`} type="number" value={Number.isNaN(u[k]) ? "" : u[k]} onChange={(e) => setU({ ...u, [k]: e.target.value === "" ? NaN : Number(e.target.value) })} /></label>)}</div>
        {cost ? <div className="metrics"><Metric label="Per request" value={usd(cost.perRequest)} /><Metric label="Daily" value={usd(cost.daily)} /><Metric label="Monthly" value={usd(cost.monthly)} /><Metric label="Annual" value={usd(cost.annual)} /></div> : <p className="warn-text" role="alert">{error}</p>}
      </Card>
    </>
  );
}
