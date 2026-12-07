import Link from "next/link";
import { redirect } from "next/navigation";
import { getCtx } from "@/server/auth/ctx";
import { homeFor } from "@/server/services/auth";
import { Avatar, AvatarStack, Badge, ButtonLink, SplitBar } from "@/components/ui";

const BRAND_PTS = [
  ["See how every metric was sourced", "Each number carries a trust label, from self-reported to 90-day verified."],
  ["Compare applications side by side", "Match score, price against your budget, trust label and past ratings in one view."],
  ["Approve drafts and track payables", "Versioned drafts, compliance checks, and a clear list of what you owe and when."],
];
const CREATOR_PTS = [
  ["A media kit that sells for you", "Shareable, verified and always current. One link for every brand conversation."],
  ["Negotiate with a clear record", "Every offer is versioned, so both sides see exactly what changed."],
  ["GST invoices and payment tracking", "CGST/SGST or IGST worked out, TDS shown, reminders when payments slip."],
];
const STEPS = [
  ["Post or apply", "Brands post a brief with budget. Creators apply with a pitch and price."],
  ["Agree terms", "Negotiate in versioned offers until both sides accept."],
  ["Create and approve", "Drafts, comments and compliance checks in one place. The creator posts on LinkedIn."],
  ["Invoice and get paid", "The creator raises a GST invoice. The brand pays directly and records the UTR."],
];

export default async function Landing() {
  const ctx = await getCtx();
  if (ctx) redirect(homeFor(ctx.user));
  return (
    <main className="landing">
      <nav className="landing-nav">
        <Link href="/" className="row" style={{ color: "inherit", gap: 10 }}><span className="logo-mark">C</span><strong style={{ fontSize: 17 }}>CreatorDesk</strong></Link>
        <div className="row desktop-only small muted" style={{ gap: 28 }}><a href="#brands" className="muted">For brands</a><a href="#creators" className="muted">For creators</a><a href="#how" className="muted">How it works</a><a href="#trust" className="muted">Trust</a></div>
        <div className="row"><Link href="/login" className="small bold" style={{ color: "var(--color-text)", padding: "0 8px" }}>Log in</Link><ButtonLink href="/signup" variant="primary">Get started</ButtonLink></div>
      </nav>

      <section className="landing-hero">
        <div className="stack" style={{ gap: 24 }}>
          <div><Badge tone="accent">LinkedIn creator marketplace · India</Badge></div>
          <h1 className="landing-h1">LinkedIn creator deals, from brief to paid invoice.</h1>
          <p className="landing-lede">Brands find creators with verified numbers. Creators get clear briefs, fair negotiation and GST invoices that get paid on time.</p>
          <div className="row" style={{ gap: 12 }}><ButtonLink href="/signup?role=brand" variant="primary" size="lg">I&apos;m a brand or agency</ButtonLink><ButtonLink href="/signup?role=creator" size="lg">I&apos;m a creator</ButtonLink></div>
          <div className="row small muted" style={{ gap: 10 }}><AvatarStack names={["PaisaPlus", "Kitebyte Cloud", "TalentBridge", "LearnLoop"]} /><span>Talent manager? <Link href="/signup?role=manager">Sign up here</Link></span></div>
        </div>
        <div className="landing-collage" aria-hidden>
          <div className="hero-ink" style={{ position: "absolute", left: 0, top: 20, width: 400, padding: 26, gap: 18, boxShadow: "var(--shadow-lg)" }}>
            <div className="xs muted">Received this financial year</div>
            <div className="amount" style={{ fontSize: 40 }}>₹1,24,500</div>
            <SplitBar onInk height={8} segments={[{ value: 124500, tone: "success" }, { value: 25850, tone: "warning" }, { value: 12150, tone: "danger" }]} />
            <div className="hero-tiles" style={{ gridTemplateColumns: "1fr 1fr" }}><div className="hero-tile" style={{ padding: 14 }}><div className="xs muted">Outstanding</div><div style={{ fontSize: 18, fontWeight: 650 }}>₹38,000</div></div><div className="hero-tile" style={{ padding: 14 }}><div className="xs flag">Overdue</div><div style={{ fontSize: 18, fontWeight: 650 }}>₹12,150</div></div></div>
          </div>
          <div className="card stack" style={{ position: "absolute", right: 0, top: 200, width: 380, padding: 22, gap: 14, boxShadow: "var(--shadow-lg)" }}>
            <div className="row" style={{ gap: 12, flexWrap: "nowrap" }}><Avatar name="PaisaPlus" size={40} shape="rounded" /><div className="grow"><div className="bold">UPI Autopay launch</div><div className="xs muted">PaisaPlus · ₹32,000 + GST</div></div><Badge tone="warning">Changes requested</Badge></div>
            <div className="segments">{Array.from({ length: 11 }, (_, i) => <span key={i} style={{ height: 5, background: i < 4 ? "var(--color-success)" : i === 4 ? "var(--color-warning)" : undefined }} />)}</div>
            <div className="row-between" style={{ padding: "12px 14px", borderRadius: "var(--radius-md)", background: "var(--color-surface-alt)" }}><span className="small bold">Submit v3 by 9 Dec</span><span className="xs bold" style={{ color: "var(--color-primary)" }}>Open draft</span></div>
          </div>
          <div className="row" style={{ position: "absolute", left: 60, bottom: 0, background: "var(--color-surface)", borderRadius: 99, padding: "10px 16px 10px 10px", boxShadow: "var(--shadow-md)", border: "1px solid var(--color-border)", gap: 10, flexWrap: "nowrap" }}>
            <Avatar name="Aarav Sharma" size={32} /><span className="small"><b>48.2k followers</b> <span className="muted">· 4.8% ER</span></span><Badge tone="accent">✓ Verified</Badge>
          </div>
        </div>
      </section>

      <section className="landing-split">
        {[{ id: "brands", eyebrow: "For brands and agencies", color: "var(--color-primary)", h: "Book creators whose numbers you can trust.", pts: BRAND_PTS },
          { id: "creators", eyebrow: "For creators and managers", color: "var(--color-accent)", h: "Spend time writing, not chasing invoices.", pts: CREATOR_PTS }].map((col) => (
          <div key={col.id} id={col.id}>
            <div className="landing-eyebrow" style={{ color: col.color }}>{col.eyebrow}</div>
            <h2 className="landing-h2" style={{ marginBottom: 20 }}>{col.h}</h2>
            {col.pts.map(([t, d]) => <div key={t} className="landing-pt"><div className="t">{t}</div><div className="d">{d}</div></div>)}
          </div>
        ))}
      </section>

      <section className="landing-section" id="how">
        <h2 className="landing-h2">How it works</h2>
        <div className="grid-4" style={{ gap: 20 }}>
          {STEPS.map(([t, d], i) => (
            <div key={t} className="stack-sm" style={{ gap: 12 }}>
              <div className="row" style={{ gap: 10, flexWrap: "nowrap" }}><span className="logo-mark" style={{ borderRadius: 99, fontSize: 14 }}>{i + 1}</span><span className="grow" style={{ height: 1, background: "var(--color-border-strong)" }} /></div>
              <div style={{ fontSize: 17, fontWeight: 650 }}>{t}</div><div className="small muted" style={{ lineHeight: 1.55 }}>{d}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="landing-section" id="trust" style={{ paddingTop: 0 }}>
        <h2 className="landing-h2">Trust and safety, built in</h2>
        <div className="grid-3" style={{ gap: 20 }}>
          <div className="card stack-sm" style={{ gap: 14, padding: 28 }}>
            <div className="row small bold" style={{ minHeight: 72, gap: 8 }}><span style={{ padding: "8px 12px", borderRadius: "var(--radius-sm)", background: "var(--color-surface-alt)" }}>Brand</span><span className="muted">→ bank →</span><span style={{ padding: "8px 12px", borderRadius: "var(--radius-sm)", background: "var(--color-surface-alt)" }}>Creator</span></div>
            <div style={{ fontSize: 18, fontWeight: 650 }}>Track-only payments</div><div className="small muted" style={{ lineHeight: 1.6 }}>Money moves directly from brand to creator. We record invoices, UTRs and status. No wallet, no float, no checkout.</div>
          </div>
          <div className="card stack-sm" style={{ gap: 14, padding: 28 }}>
            <div className="row" style={{ minHeight: 72, gap: 8 }}><Badge>Open on LinkedIn ↗</Badge><Badge>Permalink proof</Badge></div>
            <div style={{ fontSize: 18, fontWeight: 650 }}>No LinkedIn automation</div><div className="small muted" style={{ lineHeight: 1.6 }}>We never post, like, comment or scrape on anyone&apos;s behalf. Links open on LinkedIn; proof is a permalink or a screenshot.</div>
          </div>
          <div className="card stack-sm" style={{ gap: 14, padding: 28 }}>
            <div className="row" style={{ minHeight: 72, gap: 6 }}><Badge tone="info">Self-reported</Badge><Badge>Screenshot</Badge><Badge tone="primary">Analytics export</Badge><Badge tone="accent">✓ Verified</Badge></div>
            <div style={{ fontSize: 18, fontWeight: 650 }}>Verified insights</div><div className="small muted" style={{ lineHeight: 1.6 }}>Every metric shows its source. Verified means an admin checked a LinkedIn analytics export in the last 90 days.</div>
          </div>
        </div>
      </section>

      <section className="hero-ink landing-cta">
        <div><h2 className="landing-h2" style={{ margin: "0 0 8px" }}>Run your next LinkedIn campaign here.</h2><div className="muted" style={{ fontSize: 16 }}>Free during early access, for brands and creators.</div></div>
        <div className="row" style={{ gap: 12 }}><ButtonLink href="/signup?role=brand" variant="inverse" size="lg">Sign up as a brand</ButtonLink><ButtonLink href="/signup?role=creator" variant="ghost-inverse" size="lg">Sign up as a creator</ButtonLink></div>
      </section>
      <footer className="landing-foot"><span>© {new Date().getFullYear()} CreatorDesk</span><div className="row" style={{ gap: 24 }}><Link href="/terms" className="muted">Terms</Link><Link href="/privacy" className="muted">Privacy</Link></div></footer>
    </main>
  );
}
