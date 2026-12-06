import { redirect } from "next/navigation";
import { getCtx } from "@/server/auth/ctx";
import { homeFor } from "@/server/services/auth";
import { ButtonLink, Card } from "@/components/ui";

export default async function Landing() {
  const ctx = await getCtx();
  if (ctx) redirect(homeFor(ctx.user));
  return (
    <main className="public-wrap stack">
      <div className="row-between"><strong>CreatorDesk</strong><div className="row"><ButtonLink href="/login">Log in</ButtonLink><ButtonLink href="/signup" variant="primary">Sign up free</ButtonLink></div></div>
      <section className="stack" style={{ padding: "var(--space-10) 0" }}>
        <h1 style={{ fontSize: "var(--font-size-3xl)" }}>LinkedIn creator marketing, run end to end.</h1>
        <p className="muted" style={{ fontSize: "var(--font-size-lg)", maxWidth: 640 }}>Brands and agencies find LinkedIn creators, negotiate structured offers, review content with AI compliance checks, and track GST invoices and payments. Creators get a media kit, a deal pipeline, and a ledger. Free in V1.</p>
        <div className="row"><ButtonLink href="/signup?role=brand" variant="primary">I&apos;m a brand</ButtonLink><ButtonLink href="/signup?role=creator">I&apos;m a creator</ButtonLink><ButtonLink href="/signup?role=agency" variant="ghost">Agency</ButtonLink><ButtonLink href="/signup?role=manager" variant="ghost">Talent manager</ButtonLink></div>
      </section>
      <div className="grid-3">
        <Card title="For brands">Campaign builder, AI brief helper, creator discovery with trust-labelled insights, structured negotiation and payables tracking.</Card>
        <Card title="For creators">Media kit with a public link, rate card with benchmarks, GST + TDS invoices, income ledger, and the Karma community feed.</Card>
        <Card title="Built for India">INR, GST (CGST/SGST/IGST), TDS sections, ASCI disclosure checks and DPDP-ready data controls.</Card>
      </div>
      <p className="xs muted"><a href="/privacy">Privacy</a> · <a href="/terms">Terms</a></p>
    </main>
  );
}
