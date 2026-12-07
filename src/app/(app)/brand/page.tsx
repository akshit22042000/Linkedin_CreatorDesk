import Link from "next/link";
import { requireCtx } from "@/server/auth/ctx";
import { activeBrand } from "@/server/services/brands";
import { brandDeals, stageTone } from "@/server/services/deals";
import { brandPayables } from "@/server/services/money";
import { brandCampaigns } from "@/server/services/campaigns";
import { ActionRow, AvatarStack, Badge, ButtonLink, Card, EmptyState, HBarList, HeroMoneyCard, Meter, ProgressRing } from "@/components/ui";
import { formatDate, formatINR } from "@/lib/format";
import { MAIN_PATH, STAGE_LABEL, isLockedOrLater } from "@/server/lifecycle";

const ACTION: Partial<Record<string, { t: string; cta: string; urgent?: boolean }>> = {
  payment_due: { t: "Payment overdue", cta: "Mark paid", urgent: true }, invoice_raised: { t: "Invoice to pay", cta: "View invoice" },
  draft_submitted: { t: "Draft ready for review", cta: "Review draft" }, negotiating: { t: "Offer waiting for you", cta: "Respond" },
  live: { t: "Verify the live post", cta: "Verify" }, performance_reported: { t: "Performance report to review", cta: "Review" },
  applied: { t: "New application", cta: "Review" }, closed: { t: "Rate the creator", cta: "Rate" },
};
const PAID = ["marked_paid", "receipt_confirmed"];
const DONE = new Set(["closed", "rated", "rejected", "withdrawn", "cancelled"]);

export default async function BrandHome() {
  const ctx = await requireCtx();
  const b = await activeBrand(ctx);
  if (!b) return <EmptyState title="Add your first client brand" action={<ButtonLink href="/brand/clients" variant="primary">Add client</ButtonLink>} />;
  const [ds, pays, ks] = await Promise.all([brandDeals(ctx, [b.id]), brandPayables(ctx, [b.id]), brandCampaigns(ctx, [b.id])]);
  const now = Date.now();
  const locked = ds.filter((d) => isLockedOrLater(d.deal.stage) && !["cancelled", "disputed"].includes(d.deal.stage));
  const committed = locked.reduce((a, d) => a + (d.deal.agreedAmount ?? 0), 0);
  const paidRows = pays.filter((p) => PAID.includes(p.p.status));
  const paid = paidRows.reduce((a, p) => a + p.p.amount, 0);
  const overdueRows = pays.filter((p) => p.p.status === "overdue" || (!PAID.includes(p.p.status) && p.p.dueDate && p.p.dueDate.getTime() < now));
  const overdue = overdueRows.reduce((a, p) => a + p.p.amount, 0);
  const notDue = Math.max(0, committed - paid - overdue);
  const nextDue = pays.filter((p) => !PAID.includes(p.p.status) && p.p.dueDate && p.p.dueDate.getTime() >= now).sort((a, z) => a.p.dueDate!.getTime() - z.p.dueDate!.getTime())[0];
  const worst = overdueRows.sort((a, z) => (a.p.dueDate?.getTime() ?? 0) - (z.p.dueDate?.getTime() ?? 0))[0];
  const daysLate = worst?.p.dueDate ? Math.max(1, Math.round((now - worst.p.dueDate.getTime()) / 86400000)) : 0;
  const todo = ds.filter((d) => ACTION[d.deal.stage]).sort((a, z) => Number(!!ACTION[z.deal.stage]!.urgent) - Number(!!ACTION[a.deal.stage]!.urgent)).slice(0, 6);
  const isActive = (k: (typeof ks)[number]) => k.c.status === "open" || (k.c.status === "closed" && ds.some((d) => d.campaign.id === k.c.id && !DONE.has(d.deal.stage)));
  const activeKs = ks.filter(isActive);
  const openKs = activeKs.slice(0, 3);
  const activeCampaigns = activeKs.length;
  const counts = ds.reduce<Record<string, number>>((a, d) => ({ ...a, [d.deal.stage]: (a[d.deal.stage] ?? 0) + 1 }), {});
  const pipeline = MAIN_PATH.filter((s) => counts[s]).map((s) => ({ label: STAGE_LABEL[s], value: counts[s]! }));
  const scored = pays.filter((p) => p.p.dueDate && p.p.dueDate.getTime() <= now && (PAID.includes(p.p.status) || p.p.status === "overdue"));
  const onTime = scored.filter((p) => p.p.markedPaidAt && p.p.markedPaidAt.getTime() <= p.p.dueDate!.getTime() + 86400000).length;
  const score = b.paysOnTimeScore != null ? Math.round(b.paysOnTimeScore * 20) : null;
  const hour = Number(new Intl.DateTimeFormat("en-IN", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }).format(new Date()));
  const greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const canEdit = ctx.seatRole !== "viewer";

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">{new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "short", timeZone: "Asia/Kolkata" }).format(new Date())} · {b.displayName}</div>
          <h1>{greet}, {ctx.user.name.split(" ")[0]}</h1>
          <p>{todo.length ? `${todo.length} thing${todo.length === 1 ? "" : "s"} need you.` : "You're all caught up."}{overdueRows.length ? ` ${overdueRows.length} payment${overdueRows.length === 1 ? " is" : "s are"} overdue.` : ""}</p>
        </div>
        {canEdit && <div className="row"><ButtonLink href="/brand/discover" variant="secondary">Discover creators</ButtonLink><ButtonLink href="/brand/campaigns/new" variant="primary">Post a campaign</ButtonLink></div>}
      </div>

      <div className="grid-hero">
        <HeroMoneyCard
          label={`Committed to creators · ${activeCampaigns} active campaign${activeCampaigns === 1 ? "" : "s"}`} amount={formatINR(committed)}
          caption={`${locked.length} creator${locked.length === 1 ? "" : "s"} booked${locked.length ? ` · avg ${formatINR(Math.round(committed / locked.length))} per creator` : ""}`}
          action={<ButtonLink href="/brand/payments" variant="ghost-inverse" size="sm">Open payables</ButtonLink>}
          segments={[{ label: "Paid", value: paid, tone: "success" }, { label: "Committed, not yet due", value: notDue, tone: "warning" }, { label: "Overdue", value: overdue, tone: "danger" }]}
          tiles={[
            { label: "Paid", value: formatINR(paid), caption: `${paidRows.length} payment${paidRows.length === 1 ? "" : "s"} · UTR recorded` },
            { label: "Not yet due", value: formatINR(notDue), caption: nextDue ? `Next due ${formatDate(nextDue.p.dueDate)}` : "Nothing scheduled" },
            ...(overdue > 0 ? [{ label: "Overdue", value: formatINR(overdue), caption: worst ? `${worst.creator.name}${worst.invoice?.number ? ` · ${worst.invoice.number}` : ""}` : undefined, tone: "danger" as const, flag: `${daysLate} day${daysLate === 1 ? "" : "s"}` }] : []),
          ]}
        />
        <Card variant="elevated">
          <div className="stack">
            <div className="row-between"><span className="small bold muted">Pays-on-time score</span>{score != null && <Badge tone={score >= 85 ? "success" : score >= 60 ? "warning" : "danger"}>{score >= 85 ? "Reliable" : score >= 60 ? "Improving" : "At risk"}</Badge>}</div>
            {score == null ? <p className="small muted">Your score appears once your first payment falls due. Creators see it before applying.</p> : (
              <div className="row" style={{ gap: 20, flexWrap: "nowrap" }}>
                <ProgressRing value={score} size={104} tone={score >= 85 ? "success" : score >= 60 ? "warning" : "danger"} label={<span style={{ fontSize: 28, letterSpacing: "-.02em" }}>{score}</span>} sub="of 100" />
                <div className="stack-sm"><strong>{onTime} of {scored.length} payments on time</strong><span className="small muted">Creators see this score before applying.</span></div>
              </div>
            )}
            {worst && canEdit && (
              <div className="stack-sm" style={{ paddingTop: 16, borderTop: "1px solid var(--color-border)" }}>
                <div className="alert alert-danger">Mark {worst.invoice?.number ?? "the overdue payment"} paid with its UTR to protect your score.</div>
                <div><ButtonLink href="/brand/payments" size="sm">Mark paid with UTR</ButtonLink></div>
              </div>
            )}
          </div>
        </Card>
      </div>

      <div className="grid-hero" style={{ alignItems: "start" }}>
        <Card flush title="Needs your action" subtitle="Across all campaigns, most urgent first"
          actions={<>{overdueRows.length > 0 && <Badge tone="danger">{overdueRows.length} overdue</Badge>}{todo.length > 0 && <Badge tone="warning">{todo.length} waiting</Badge>}</>}>
          {todo.length === 0 ? <p className="small muted" style={{ padding: "0 var(--space-6) var(--space-6)" }}>You&apos;re all caught up.</p> : (
            <div className="action-list">
              {todo.map((d, i) => (
                <ActionRow key={d.deal.id} href={`/deals/${d.deal.id}`} avatar={{ name: d.creator.name, src: d.creator.photoUrl, shape: "circle" }}
                  title={ACTION[d.deal.stage]!.t} subtitle={`${d.creator.name} · ${d.campaign.title}`}
                  stage={{ label: STAGE_LABEL[d.deal.stage], tone: stageTone(d.deal.stage) }} when={formatDate(d.deal.stageChangedAt)}
                  action={<ButtonLink href={`/deals/${d.deal.id}`} size="sm" variant={i === 0 ? "primary" : "secondary"}>{ACTION[d.deal.stage]!.cta}</ButtonLink>} />
              ))}
            </div>
          )}
        </Card>
        <Card title="Pipeline" actions={<span className="xs muted">{ds.length} deals · all campaigns</span>}>
          {pipeline.length ? <HBarList rows={pipeline} /> : <p className="small muted">No creators yet. <Link href="/brand/discover">Discover creators</Link></p>}
          <div className="row-between small" style={{ marginTop: 16, paddingTop: 12, borderTop: "1px solid var(--color-border)" }}><span className="muted">Disputed</span><Badge tone={counts.disputed ? "danger" : "neutral"}>{counts.disputed ? counts.disputed : "None"}</Badge></div>
        </Card>
      </div>

      <section className="stack">
        <div className="row-between"><h2 style={{ margin: 0 }}>Active campaigns</h2><ButtonLink href="/brand/campaigns" variant="ghost" size="sm">All campaigns</ButtonLink></div>
        {openKs.length === 0 ? <EmptyState title="No active campaigns" body="Post a campaign and creators who match will apply." action={canEdit ? <ButtonLink href="/brand/campaigns/new" variant="primary">Post a campaign</ButtonLink> : undefined} /> : (
          <div className="grid-3">
            {openKs.map((k) => {
              const kd = ds.filter((d) => d.campaign.id === k.c.id);
              const booked = kd.filter((d) => isLockedOrLater(d.deal.stage) && !["cancelled", "disputed"].includes(d.deal.stage));
              const target = k.c.creatorCount || 1;
              return (
                <Link key={k.c.id} href={`/brand/campaigns/${k.c.id}`} className="card tile-link stack">
                  <div className="row-between"><Badge tone={k.c.status === "open" ? "primary" : "success"}>{k.c.status === "open" ? "Accepting applications" : "In progress"}</Badge><span className="xs muted">{k.applied} applied</span></div>
                  <div><div style={{ fontSize: 16, fontWeight: 650 }}>{k.c.title}</div><div className="small muted" style={{ marginTop: 4 }}>{target} creator{target === 1 ? "" : "s"}{k.c.budgetMin && k.c.budgetMax ? ` · ${formatINR(k.c.budgetMin)}–${formatINR(k.c.budgetMax)} each` : ""}</div></div>
                  <div className="stack-sm"><div className="row-between xs muted"><span>Creators booked</span><b style={{ color: "var(--color-text)" }}>{booked.length} of {target}</b></div><Meter value={(booked.length / target) * 100} /></div>
                  <div className="row-between" style={{ paddingTop: 14, borderTop: "1px solid var(--color-border)" }}>
                    {booked.length ? <AvatarStack names={booked.map((d) => d.creator.name)} /> : <span className="xs muted">No one booked yet</span>}
                    <span className="xs muted">{k.c.applicationClose ? `Closes ${formatDate(k.c.applicationClose)}` : ""}</span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
      {!b.billingAddress && canEdit && <Card title="Finish your brand profile" subtitle="Every campaign brief inherits your guidelines"><ButtonLink href="/brand/profile">Brand &amp; guidelines</ButtonLink></Card>}
    </>
  );
}
