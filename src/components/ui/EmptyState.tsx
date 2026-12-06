import type { ReactNode } from "react";
export function EmptyState({ title, body, action }: { title: string; body?: ReactNode; action?: ReactNode }) {
  return <div className="empty"><h3>{title}</h3>{body && <p>{body}</p>}{action}</div>;
}
