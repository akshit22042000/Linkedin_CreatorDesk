import type { ReactNode } from "react";
import { TrustLabel, type TrustLevel } from "./Viz";
export function StatTile({ label, value, sub, size = "md", trust, delta, chart }: { label: ReactNode; value: ReactNode; sub?: ReactNode; size?: "md" | "lg"; trust?: TrustLevel; delta?: { value: ReactNode; tone: "success" | "danger" }; chart?: ReactNode }) {
  const body = (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <div className="label"><span>{label}</span>{trust && <TrustLabel level={trust} />}</div>
      <div className="value">{value}</div>
      {delta && <div className={`xs delta-${delta.tone}`}>{delta.value}</div>}
      {sub && <div className="sub">{sub}</div>}
    </div>
  );
  return <div className={["stat", size === "lg" && "stat-lg", chart && "stat-chart"].filter(Boolean).join(" ")}>{body}{chart}</div>;
}
