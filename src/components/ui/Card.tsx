import type { ReactNode } from "react";
export type CardVariant = "default" | "elevated" | "ink" | "flat";
export function Card({ title, subtitle, actions, children, className, flat, variant = "default", flush }: { title?: ReactNode; subtitle?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; flat?: boolean; variant?: CardVariant; flush?: boolean }) {
  const v = flat ? "flat" : variant;
  return (
    <section className={["card", v !== "default" && `card-${v}`, flush && "card-flush", className].filter(Boolean).join(" ")}>
      {(title || actions) && (
        <div className="card-head">
          <div>{typeof title === "string" ? <h3>{title}</h3> : title}{subtitle && <div className="card-sub">{subtitle}</div>}</div>
          {actions && <div className="row">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}
