import Link from "next/link";
import { Badge, Card, EmptyState } from "@/components/ui";
import { formatDate } from "@/shared/format";

type Ev = { date: Date; kind: "draft" | "live" | "payment"; label: string; dealId: string };
const TONE = { draft: "warning", live: "primary", payment: "danger" } as const;

/** Agenda-style content calendar grouped by month (works on mobile). */
export function Calendar({ events }: { events: Ev[] }) {
  if (!events.length) return <EmptyState title="Nothing scheduled" body="Draft due dates, go-live dates and payment due dates show up here." />;
  const months = new Map<string, Ev[]>();
  for (const e of events) { const k = e.date.toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "Asia/Kolkata" }); months.set(k, [...(months.get(k) ?? []), e]); }
  const today = Date.now();
  return (
    <div className="stack">
      {[...months.entries()].map(([m, evs]) => (
        <Card key={m} title={m}>
          <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {evs.map((e, i) => (
              <li key={i} className="row" style={{ padding: "6px 0", borderBottom: "1px solid var(--color-border)", opacity: e.date.getTime() < today - 86_400_000 ? 0.6 : 1 }}>
                <span className="small" style={{ width: 110 }}>{formatDate(e.date)}</span>
                <Badge tone={TONE[e.kind]}>{e.kind}</Badge>
                <Link className="small grow" href={`/deals/${e.dealId}${e.kind === "payment" ? "?tab=payments" : e.kind === "draft" ? "?tab=content" : ""}`}>{e.label}</Link>
              </li>
            ))}
          </ul>
        </Card>
      ))}
    </div>
  );
}
