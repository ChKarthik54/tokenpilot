import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { emptyState, load, save, type State } from "../lib/storage";
import type { Workload } from "../types";

const store = (() => { try { return window.localStorage; } catch { return null; } })();
export const DEFAULTS: Workload = {
  name: "My workload", prompt: "", category: "General conversation", inputTokens: 1000, outputTokens: 500, cachedTokens: 0,
  requestsPerDay: 1000, daysPerMonth: 30, budget: null, preference: "cost", providers: [], modelIds: [], requiredContext: 0,
  requiredOutput: 0, capabilities: [], batch: false, includeUnverified: false, baselineId: "claude-opus-5-5",
};
export const EXAMPLE: Workload = {
  ...DEFAULTS, name: "Sample: support ticket triage", category: "Classification",
  prompt: "Classify this support ticket as billing, bug, feature request or other. Reply with JSON.",
  inputTokens: 2000, outputTokens: 500, requestsPerDay: 1000, budget: 100,
};

interface Ctx { state: State; set: (patch: Partial<State>) => void; persisted: boolean; toast: (m: string) => void }
const C = createContext<Ctx>(null!);
export const useApp = () => useContext(C);
export function Provider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(() => load(store));
  const [persisted, setPersisted] = useState(true);
  const [message, setMessage] = useState("");
  useEffect(() => { setPersisted(save(store, state)); }, [state]);
  useEffect(() => { document.documentElement.dataset.theme = state.theme; }, [state.theme]);
  useEffect(() => { if (message) { const t = setTimeout(() => setMessage(""), 3500); return () => clearTimeout(t); } return undefined; }, [message]);
  return (
    <C.Provider value={{ state, persisted, set: (p) => setState((s) => ({ ...s, ...p })), toast: setMessage }}>
      {children}
      <div className="toast" role="status" aria-live="polite" hidden={!message}>{message}</div>
    </C.Provider>
  );
}
export const slug = (id: string) => id.replace(/[^a-zA-Z0-9]+/g, "-");

export async function saveFile(filename: string, data: string, toast: (m: string) => void) {
  const claude = (window as any).claude;
  try {
    if (claude?.use) {
      const d = await claude.use("downloads");
      if (d) await d.save({ filename, data });
      else { await navigator.clipboard.writeText(data); toast("Downloads are unavailable here, so the content was copied."); }
      return;
    }
    const url = URL.createObjectURL(new Blob([data]));
    const a = Object.assign(document.createElement("a"), { href: url, download: filename });
    a.click(); URL.revokeObjectURL(url);
  } catch { toast("The file was not saved."); }
}
