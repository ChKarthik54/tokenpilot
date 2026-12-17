import { useMemo, useState } from "react";
import { CostChart } from "../../components/charts";
import { Card, Empty, Head, Metric } from "../../components/ui";
import { suggestions } from "../../lib/optimization-engine";
import { analyze } from "../../lib/recommendation-engine";
import { CATEGORIES } from "../../lib/validators";
import { usd } from "../../lib/utils";
import { models, verifiedAt } from "../../services/model.service";
import { DEFAULTS, EXAMPLE, slug, useApp } from "../state";

export function Overview() {
  const { state, set } = useApp();
  const a = useMemo(() => (state.last ? analyze(models, state.last, state.scores) : null), [state.last, state.scores]);
  const d = { ...DEFAULTS, ...state.draft };
  const [q, setQ] = useState({ category: d.category, inputTokens: d.inputTokens, outputTokens: d.outputTokens, requestsPerDay: d.requestsPerDay });
  const go = () => { set({ draft: { ...d, ...q } }); location.hash = "optimizer"; };
  const sample = () => { set({ draft: EXAMPLE, last: EXAMPLE }); };
  const tips = a && state.last ? suggestions(a, state.last) : [];
  return (
    <>
      <Head title="Overview" text={`The smarter way to optimize AI costs. Prices checked ${verifiedAt}.`}><a className="button primary" href="#optimizer">New analysis</a></Head>
      {a && state.last ? <>
        <p className="muted">From your latest analysis: “{state.last.name}”{state.last.name.startsWith("Sample:") && <span className="badge">Sample data</span>}</p>
        <div className="metrics">
          <Metric label="Monthly spend (estimate)" value={a.recommended ? usd(a.recommended.cost!.monthly) : "No match"} />
          <Metric label="Recommended model" value={a.recommended?.model.name ?? "None"} />
          <Metric label="Potential savings" value={a.savings ? usd(a.savings.absolute) : "No baseline"} hint={a.baseline ? `per month vs ${a.baseline.model.name}` : undefined} />
          <Metric label="Eligible models" value={a.ranked.length} />
        </div>
      </> : <Empty title="No analysis yet"><span>Run one to see spend, savings and a recommendation.</span><div className="row"><a className="button primary" href="#optimizer">Start an analysis</a><button onClick={sample}>Try sample data</button></div></Empty>}
      <div className="grid2">
        <Card title="Quick workload">
          <div className="form">
            <label className="field wide"><span>Task category</span><select value={q.category} onChange={(e) => setQ({ ...q, category: e.target.value })}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></label>
            {([["inputTokens", "Input tokens"], ["outputTokens", "Output tokens"], ["requestsPerDay", "Requests per day"]] as const).map(([k, l]) =>
              <label className="field" key={k}><span>{l}</span><input id={`q-${k}`} type="number" min="0" value={q[k]} onChange={(e) => setQ({ ...q, [k]: Number(e.target.value) })} /></label>)}
          </div>
          <div className="row end"><button className="primary" onClick={go}>Continue in optimizer</button></div>
        </Card>
        {a ? <CostChart a={a} /> : <Card title="Monthly cost comparison"><Empty title="The chart appears after an analysis" /></Card>}
        <Card title="Recent saved analyses">
          {state.history.length ? <ul className="list">{state.history.slice(0, 4).map((h) => <li key={h.id}><a href="#history">{h.workload.name}</a><span className="mono">{h.monthly === null ? "No match" : `${usd(h.monthly)}/mo`}</span></li>)}</ul> : <Empty title="Nothing saved yet" />}
        </Card>
        <Card title="Optimization insights">
          {tips.length ? <ul className="list">{tips.slice(0, 3).map((t) => <li key={t.title}><span>{t.title}</span><span className="mono">-{usd(t.monthlySaving)}/mo</span></li>)}</ul> : <Empty title="Insights come from your analysis" />}
        </Card>
        <Card title="Lowest input prices in the catalog" action={<a href="#models">All models</a>}>
          <ul className="list">{models.filter((m) => m.isActive).sort((x, y) => x.inputPricePerMillion! - y.inputPricePerMillion!).slice(0, 5).map((m) =>
            <li key={m.id}><a href={`#model-${slug(m.id)}`}>{m.name}</a><span className="mono">{usd(m.inputPricePerMillion)} / {usd(m.outputPricePerMillion)}</span></li>)}</ul>
          <p className="muted">Input / output per million tokens.</p>
        </Card>
      </div>
    </>
  );
}
