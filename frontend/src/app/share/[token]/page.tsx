import { load } from "@/api/load";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Badge, Card, Table } from "@/components/ui";
import { compact, formatINR } from "@/shared/format";

export const metadata: Metadata = { robots: { index: false, follow: false }, title: "Campaign report · CreatorDesk" };

/** Read-only campaign report an agency shares with its client (no login, no personal/financial identifiers). */
export default async function Share({ params }: { params: Promise<{ token: string }> }) {
  const { report: r } = await load("share", { token: (await params).token });
  if (!r) notFound();
  return (
    <main className="container stack" style={{ maxWidth: 1000, margin: "0 auto", padding: "var(--space-6) var(--space-4)" }}>
      <div className="page-head"><div><h1>{r.brand.name} · campaign report</h1><p>Shared read-only by your agency via CreatorDesk.</p></div></div>
      {r.campaigns.length === 0 && <Card><p className="muted">No published campaigns yet.</p></Card>}
      {r.campaigns.map((k) => (
        <Card key={k.id} title={<h3>{k.title} <Badge>{k.status}</Badge></h3>} actions={<span className="small muted">{compact(k.totals.impressions)} impressions · {compact(k.totals.engagements)} engagements · {formatINR(k.spend)} booked</span>}>
          <Table rowKey={(x) => x.slug + x.stage} rows={k.rows} empty="No creators booked yet" columns={[
            { key: "c", header: "Creator", render: (x) => <><a href={`/kit/${x.slug}`}>{x.creator}</a><div className="xs muted">{x.headline}</div></> },
            { key: "s", header: "Status", render: (x) => x.stage },
            { key: "l", header: "Post", render: (x) => x.live ? <a href={x.live} target="_blank" rel="noreferrer">View on LinkedIn</a> : "—" },
            { key: "i", header: "Impressions", render: (x) => x.perf ? `${compact(x.perf.impressions)} (T+${x.perf.day})` : "—" },
            { key: "e", header: "Eng. rate", render: (x) => x.perf?.impressions ? `${(((x.perf.reactions + x.perf.comments + x.perf.reposts) / x.perf.impressions) * 100).toFixed(2)}%` : "—" },
          ]} />
        </Card>
      ))}
      <p className="xs muted">Performance figures are reported by creators (screenshots/exports attached in CreatorDesk).</p>
    </main>
  );
}
