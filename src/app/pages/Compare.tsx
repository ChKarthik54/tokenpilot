import { Fragment, useState } from "react";
import { Card, Empty, Head } from "../../components/ui";
import { toCsv } from "../../lib/export";
import { analyze, evaluate, type Evaluated } from "../../lib/recommendation-engine";
import { PROVIDERS } from "../../lib/validators";
import { compact, usd } from "../../lib/utils";
import { models } from "../../services/model.service";
import { EXAMPLE, saveFile, slug, useApp } from "../state";
import { CAP } from "./Optimizer";

type Col = { k: string; label: string; get: (e: Evaluated) => number | string | null; show?: (e: Evaluated) => string };
export const COLS: Col[] = [
  { k: "name", label: "Model", get: (e) => e.model.name },
  { k: "provider", label: "Provider", get: (e) => e.model.provider },
  { k: "in", label: "Input /M", get: (e) => e.model.inputPricePerMillion, show: (e) => usd(e.model.inputPricePerMillion) },
  { k: "out", label: "Output /M", get: (e) => e.model.outputPricePerMillion, show: (e) => usd(e.model.outputPricePerMillion) },
  { k: "cached", label: "Cached /M", get: (e) => e.model.cachedInputPricePerMillion, show: (e) => usd(e.model.cachedInputPricePerMillion) },
  { k: "ctx", label: "Context", get: (e) => e.model.contextWindow, show: (e) => compact(e.model.contextWindow) },
  { k: "max", label: "Max output", get: (e) => e.model.maxOutputTokens, show: (e) => compact(e.model.maxOutputTokens) },
  { k: "req", label: "Per request", get: (e) => e.cost?.perRequest ?? null, show: (e) => usd(e.cost?.perRequest) },
  { k: "day", label: "Daily", get: (e) => e.cost?.daily ?? null, show: (e) => usd(e.cost?.daily) },
  { k: "month", label: "Monthly", get: (e) => e.cost?.monthly ?? null, show: (e) => usd(e.cost?.monthly) },
  { k: "year", label: "Annual", get: (e) => e.cost?.annual ?? null, show: (e) => usd(e.cost?.annual) },
  { k: "score", label: "Score", get: (e) => e.score, show: (e) => (e.score === null ? "Not ranked" : e.score.toFixed(1)) },
];

export function Compare() {
  const { state, set, toast } = useApp();
  const [search, setSearch] = useState("");
  const [provider, setProvider] = useState("");
  const [sort, setSort] = useState<{ k: string; dir: 1 | -1 }>({ k: "month", dir: 1 });
  const [open, setOpen] = useState<string | null>(null);
  const w = state.last ?? EXAMPLE;
  const picked = state.compare.filter((id) => models.some((m) => m.id === id));
  const a = analyze(models, w, state.scores);
  const col = COLS.find((c) => c.k === sort.k)!;
  const rows = picked.map((id) => a.ranked.concat(a.excluded).find((e) => e.model.id === id) ?? evaluate(models.find((m) => m.id === id)!, w, a.date))
    .filter((e) => (!provider || e.model.provider === provider) && e.model.name.toLowerCase().includes(search.toLowerCase()))
    .sort((x, y) => {
      const p = col.get(x), q = col.get(y);
      if (p === null || q === null) return p === q ? 0 : p === null ? 1 : -1; // unknown always last
      return (typeof p === "number" ? p - (q as number) : p.localeCompare(q as string)) * sort.dir;
    });
  const lowest = Math.min(...rows.filter((e) => e.eligible && e.cost).map((e) => e.cost!.monthly));
  const status = (e: Evaluated) => (w.budget === null || w.budget === 0 || !e.cost ? "No budget" : e.cost.monthly <= w.budget ? "Within budget" : "Over budget");
  const toggle = (id: string) => set({ compare: picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id] });
  return (
    <>
      <Head title="Compare Models" text="Side-by-side prices and costs for the same workload.">
        <button disabled={!rows.length} onClick={() => saveFile("tokenpilot-comparison.csv", toCsv(rows), toast)}>Export CSV</button>
      </Head>
      <p className="muted">Workload: “{w.name}”, {w.inputTokens.toLocaleString()} in / {w.outputTokens.toLocaleString()} out, {w.requestsPerDay.toLocaleString()} requests a day.{!state.last && <span className="badge">Sample data</span>} <a href="#optimizer">Change</a></p>
      <Card title={`Selected models (${picked.length})`} action={picked.length ? <button onClick={() => set({ compare: [] })}>Clear</button> : undefined}>
        <label className="field"><span>Add a model</span><select value="" onChange={(e) => e.target.value && toggle(e.target.value)}><option value="">Choose…</option>{models.filter((m) => !picked.includes(m.id)).map((m) => <option key={m.id} value={m.id}>{m.provider}: {m.name}</option>)}</select></label>
        <div className="chips">{picked.map((id) => <button key={id} onClick={() => toggle(id)} aria-label={`Remove ${id}`}>{models.find((m) => m.id === id)!.name} ×</button>)}</div>
      </Card>
      {!picked.length ? <Empty title="No models selected"><span>Add at least two to compare.</span><button onClick={() => set({ compare: a.ranked.slice(0, 4).map((e) => e.model.id) })}>Add the 4 cheapest eligible</button></Empty> : <Card>
        <div className="form">
          <label className="field"><span>Search</span><input value={search} onChange={(e) => setSearch(e.target.value)} /></label>
          <label className="field"><span>Provider</span><select value={provider} onChange={(e) => setProvider(e.target.value)}><option value="">All</option>{PROVIDERS.map((p) => <option key={p}>{p}</option>)}</select></label>
        </div>
        <div className="scroll"><table className="compare"><thead><tr>
          {COLS.map((c) => <th key={c.k} aria-sort={sort.k === c.k ? (sort.dir === 1 ? "ascending" : "descending") : undefined}><button className="th" onClick={() => setSort({ k: c.k, dir: sort.k === c.k ? (-sort.dir as 1 | -1) : 1 })}>{c.label}{sort.k === c.k ? (sort.dir === 1 ? " ↑" : " ↓") : ""}</button></th>)}
          <th>Budget</th><th>Eligible</th></tr></thead>
          <tbody>{rows.map((e) => <Fragment key={e.model.id}>
            <tr>{COLS.map((c, i) => <td key={c.k} className={c.k === "month" && e.eligible && e.cost?.monthly === lowest ? "lowest" : ""}>
              {i === 0 ? <button className="th" aria-expanded={open === e.model.id} onClick={() => setOpen(open === e.model.id ? null : e.model.id)}>{open === e.model.id ? "▾" : "▸"} {e.model.name}</button> : c.show ? c.show(e) : c.get(e)}
              {c.k === "month" && e.eligible && e.cost?.monthly === lowest && <span className="badge">Lowest</span>}</td>)}
              <td>{status(e)}</td><td>{e.eligible ? "Yes" : "No"}</td></tr>
            {open === e.model.id && <tr><td colSpan={COLS.length + 2}><div className="detail">
              <p>{e.model.description}</p>
              <p>{Object.entries(e.model.capabilities).map(([k, v]) => `${CAP[k as keyof typeof CAP]}: ${v === null ? "not verified" : v ? "yes" : "no"}`).join(" · ")}</p>
              {[...e.reasons, ...e.warnings, ...e.model.pricingNotes].map((r) => <div key={r} className="muted">{r}</div>)}
              <a href={`#model-${slug(e.model.id)}`}>Open model page</a></div></td></tr>}
          </Fragment>)}</tbody></table></div>
      </Card>}
    </>
  );
}
