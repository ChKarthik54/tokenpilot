import { Component, useEffect, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { models } from "../services/model.service";
import { Empty } from "../components/ui";
import { Compare } from "./pages/Compare";
import { ModelPage, Models } from "./pages/Models";
import { Optimizer } from "./pages/Optimizer";
import { History, Methodology, Settings } from "./pages/Other";
import { Overview } from "./pages/Overview";
import { Provider, slug, useApp } from "./state";

const NAV = [["home", "Overview", "◫"], ["optimizer", "Cost Optimizer", "◎"], ["compare", "Compare Models", "⇄"], ["models", "Model Catalog", "▤"], ["history", "History", "◷"], ["methodology", "Methodology", "ƒ"], ["prefs", "Settings", "⚙"]] as const;
const read = () => location.hash.slice(1) || "home";

class Boundary extends Component<{ children: ReactNode }, { error: boolean }> {
  state = { error: false };
  static getDerivedStateFromError() { return { error: true }; }
  render() {
    return this.state.error ? <Empty title="Something went wrong on this page"><button onClick={() => this.setState({ error: false })}>Try again</button><a href="#home">Go to overview</a></Empty> : this.props.children;
  }
}

function Shell() {
  const { state, set } = useApp();
  const [route, setRoute] = useState(read);
  const [drawer, setDrawer] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    const on = () => { setRoute(read()); setDrawer(false); window.scrollTo(0, 0); };
    const key = (e: KeyboardEvent) => e.key === "Escape" && setDrawer(false);
    addEventListener("hashchange", on); addEventListener("keydown", key);
    return () => { removeEventListener("hashchange", on); removeEventListener("keydown", key); };
  }, []);
  const modelId = route.startsWith("model-") ? route.slice(6) : null;
  const section = modelId !== null ? "models" : route;
  const found = NAV.find((n) => n[0] === section);
  const title = modelId !== null ? models.find((m) => slug(m.id) === modelId)?.name ?? "Not found" : found?.[1] ?? "Not found";
  useEffect(() => { document.title = `${title} · TokenPilot`; }, [title]);
  const page = modelId !== null ? <ModelPage key={modelId} id={modelId} />
    : ({ home: <Overview />, optimizer: <Optimizer />, compare: <Compare />, models: <Models />, history: <History />, methodology: <Methodology />, prefs: <Settings /> } as Record<string, ReactNode>)[route]
    ?? <Empty title="Page not found"><a className="button" href="#home">Go to overview</a></Empty>;
  return (
    <div className={`shell ${collapsed ? "collapsed" : ""}`}>
      {drawer && <div className="scrim" onClick={() => setDrawer(false)} />}
      <aside className={drawer ? "open" : ""} id="nav">
        <a className="brand" href="#home"><b>▲</b><span>TokenPilot</span></a>
        <nav aria-label="Main">{NAV.map(([k, label, icon]) => <a key={k} href={`#${k}`} aria-current={section === k ? "page" : undefined} title={label} onClick={() => setDrawer(false)}><i aria-hidden="true">{icon}</i><span>{label}</span></a>)}</nav>
        <button className="collapse" onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}>{collapsed ? "»" : "« Collapse"}</button>
      </aside>
      <div className="main">
        <header className="top">
          <button className="menu" aria-label="Open navigation" aria-expanded={drawer} aria-controls="nav" onClick={() => setDrawer(!drawer)}>☰</button>
          <div className="crumbs" aria-label="Breadcrumb"><a href="#home">TokenPilot</a><span>/</span>{modelId !== null && <><a href="#models">Models</a><span>/</span></>}<strong>{title}</strong></div>
          <button aria-label="Switch theme" onClick={() => set({ theme: state.theme === "dark" ? "light" : "dark" })}>{state.theme === "dark" ? "☀" : "☾"}</button>
          <a className="button" href="#methodology" aria-label="Help and methodology">?</a>
        </header>
        <main><Boundary key={route}>{page}</Boundary></main>
      </div>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<Provider><Shell /></Provider>);
