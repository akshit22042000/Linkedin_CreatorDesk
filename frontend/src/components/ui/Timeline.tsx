import type { ReactNode } from "react";
export function Timeline({ items }: { items: { id: string; title: ReactNode; when: string; body?: ReactNode }[] }) {
  if (!items.length) return <p className="muted">No activity yet.</p>;
  return <ul className="timeline">{items.map((i) => <li key={i.id}><div>{i.title}</div><div className="when">{i.when}</div>{i.body && <div className="small">{i.body}</div>}</li>)}</ul>;
}
