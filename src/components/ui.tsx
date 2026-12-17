import type { ReactNode } from "react";
export const Card = ({ title, children, action }: { title?: string; children: ReactNode; action?: ReactNode }) => (
  <section className="card">
    {(title || action) && <header className="card-head">{title && <h2>{title}</h2>}{action}</header>}
    {children}
  </section>
);
export const Metric = ({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) => (
  <div className="metric"><div className="label">{label}</div><div className="value">{value}</div>{hint && <div className="hint">{hint}</div>}</div>
);
export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="empty"><strong>{title}</strong>{children}</div>
);
export const Head = ({ title, text, children }: { title: string; text: string; children?: ReactNode }) => (
  <div className="page-head"><div><h1>{title}</h1><p>{text}</p></div><div className="row">{children}</div></div>
);
