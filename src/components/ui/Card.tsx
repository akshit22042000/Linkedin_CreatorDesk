import type { ReactNode } from "react";
export function Card({ title, actions, children, className, flat }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; flat?: boolean }) {
  return (
    <section className={["card", flat && "card-flat", className].filter(Boolean).join(" ")}>
      {(title || actions) && <div className="card-head">{typeof title === "string" ? <h3>{title}</h3> : title}<div className="row">{actions}</div></div>}
      {children}
    </section>
  );
}
