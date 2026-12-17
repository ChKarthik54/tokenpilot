import { useState } from "react";
import { Card, Empty, Head } from "../../components/ui";
import { WEIGHTS } from "../../lib/recommendation-engine";
import { emptyState, withoutPrompts } from "../../lib/storage";
import { usd } from "../../lib/utils";
import { models } from "../../services/model.service";
import { saveFile, useApp } from "../state";

export function History() {
  const { state, set, toast } = useApp();
  return (
    <>
      <Head title="History" text="Analyses saved in this browser.">
        <button disabled={!state.history.length} onClick={() => saveFile("tokenpilot-history.json", JSON.stringify(withoutPrompts({ ...state }).history, null, 2), toast)}>Export JSON</button>
      </Head>
      {!state.history.length ? <Empty title="No saved analyses"><a className="button primary" href="#optimizer">Run an analysis</a></Empty> :
        <Card><ul className="list">{state.history.map((h) => <li key={h.id}>
          <div><strong>{h.workload.name}</strong><div className="muted">{new Date(h.savedAt).toLocaleString()} · {h.model ?? "No match"} · {h.monthly === null ? "" : `${usd(h.monthly)}/mo when saved`}</div>
            {h.snapshot && <div className="muted">Prices used: {usd(h.snapshot.rates.input)} in, {usd(h.snapshot.rates.output)} out per million (catalog {h.snapshot.catalogVersion})</div>}</div>
          <div className="row"><button onClick={() => { set({ draft: h.workload, last: h.workload }); location.hash = "optimizer"; }}>Recalculate</button>
            <button onClick={() => set({ history: state.history.filter((x) => x.id !== h.id) })}>Delete</button></div></li>)}</ul></Card>}
    </>
  );
}

export function Settings() {
  const { state, set, toast, persisted } = useApp();
  const [confirm, setConfirm] = useState(false);
  const score = (id: string, k: "quality" | "speed", v: string) => {
    const entry = { ...state.scores[id] };
    if (v === "") delete entry[k]; else entry[k] = Math.min(100, Math.max(0, Number(v)));
    set({ scores: { ...state.scores, [id]: entry } });
  };
  return (
    <>
      <Head title="Settings" text="Stored only in this browser." />
      {!persisted && <p className="warn-text">This browser blocks storage, so changes last only until you close the page.</p>}
      <Card title="Appearance"><div className="row">{(["dark", "light"] as const).map((t) => <button key={t} aria-pressed={state.theme === t} onClick={() => set({ theme: t })}>{t === "dark" ? "Dark" : "Light"}</button>)}</div></Card>
      <Card title="Your evaluation scores">
        <p className="muted">No comparable public benchmark is built in. Enter 0–100 scores from your own tests. Quality or speed counts only when every eligible model has a value.</p>
        <details><summary>Edit scores</summary><div className="scroll"><table><thead><tr><th>Model</th><th>Quality</th><th>Speed</th></tr></thead><tbody>
          {models.filter((m) => m.isActive).map((m) => <tr key={m.id}><td>{m.name}</td>{(["quality", "speed"] as const).map((k) =>
            <td key={k}><input className="score" type="number" min="0" max="100" aria-label={`${k} score for ${m.name}`} value={state.scores[m.id]?.[k] ?? ""} onChange={(e) => score(m.id, k, e.target.value)} /></td>)}</tr>)}
        </tbody></table></div></details>
      </Card>
      <Card title="Your data"><div className="row">
        <button onClick={() => saveFile("tokenpilot-data.json", JSON.stringify(withoutPrompts(state), null, 2), toast)}>Export all data</button>
        {confirm ? <><button className="danger" onClick={() => { set({ ...emptyState(), theme: state.theme }); setConfirm(false); toast("All data cleared."); }}>Confirm delete</button><button onClick={() => setConfirm(false)}>Cancel</button></>
          : <button onClick={() => setConfirm(true)}>Delete all data</button>}
      </div></Card>
    </>
  );
}

export function Methodology() {
  return (
    <>
      <Head title="Methodology" text="How every number here is produced." />
      <Card title="Cost"><p className="mono">request = (uncached input × input price + cached × cached price + output × output price) ÷ 1,000,000</p>
        <p>Daily = request × requests per day. Monthly = daily × operating days. Annual = monthly × 12. Arithmetic uses exact integers; rounding happens only for display.</p></Card>
      <Card title="Eligibility"><p>A model is excluded if it is deprecated, filtered out, lacks a required capability, or cannot fit the input and output. Unverified limits also exclude it unless you allow them. Each exclusion shows its reasons.</p></Card>
      <Card title="Ranking"><p>Cost score = 100 × (most expensive − this) ÷ (most expensive − cheapest). Equal costs all score 100. Ties break by monthly cost, then model id.</p>
        <div className="scroll"><table><thead><tr><th>Mode</th><th>Cost</th><th>Quality</th><th>Speed</th></tr></thead><tbody>{Object.entries(WEIGHTS).map(([k, w]) => <tr key={k}><td>{k}</td><td>{w.cost * 100}%</td><td>{w.quality * 100}%</td><td>{w.speed * 100}%</td></tr>)}</tbody></table></div>
        <p>A dimension without a score for every eligible model is dropped for all of them, and the other weights are rescaled.</p></Card>
      <Card title="Tokens"><p>Token counts from text are an approximation, not a tokenizer. You can always type your own number. Prompts are never sent anywhere.</p></Card>
      <Card title="Data limits"><ul className="notes"><li>List prices only. Taxes, negotiated discounts, tool fees, cache writes and cache storage are excluded.</li><li>Prices are a snapshot. Check the official page before committing spend.</li><li>DeepSeek uses peak rates; off-peak is half.</li></ul></Card>
    </>
  );
}
