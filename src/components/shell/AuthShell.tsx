import Link from "next/link";
import type { ReactNode } from "react";
import { Badge, SplitBar } from "@/components/ui";

/** Split auth layout: ink story panel on the left, form on the right. */
export function AuthShell({ title, subtitle, children }: { title: string; subtitle?: ReactNode; children: ReactNode }) {
  return (
    <main className="auth-split">
      <aside className="auth-story">
        <Link href="/" className="row" style={{ gap: 10, color: "inherit" }}><span className="logo-mark" style={{ background: "var(--color-surface)", color: "var(--color-ink)" }}>C</span><strong style={{ fontSize: 17 }}>CreatorDesk</strong></Link>
        <div className="stack" style={{ gap: 20 }}>
          <h2 style={{ fontSize: 36, lineHeight: 1.1, letterSpacing: "-.025em", margin: 0 }}>LinkedIn creator deals, from brief to paid invoice.</h2>
          <div className="hero-tile" style={{ padding: 20, gap: 12 }}>
            <div className="xs muted">Received this financial year</div>
            <div style={{ fontSize: 30, fontWeight: 700, letterSpacing: "-.02em" }}>₹1,24,500</div>
            <SplitBar onInk height={8} segments={[{ value: 124500, tone: "success" }, { value: 25850, tone: "warning" }, { value: 12150, tone: "danger" }]} />
          </div>
          <ul className="auth-points">
            <li><b>Track-only payments.</b> Brands pay creators directly; we record invoices and UTRs.</li>
            <li><b>No LinkedIn automation.</b> We never post, like or scrape on anyone&apos;s behalf.</li>
            <li><b>Every metric shows its source.</b> <Badge tone="accent">✓ Verified</Badge> means checked in the last 90 days.</li>
          </ul>
        </div>
        <span className="xs muted">Built for India · GST, TDS and DPDP-ready</span>
      </aside>
      <section className="auth-form">
        <div className="stack" style={{ width: "100%", maxWidth: 440, gap: 24 }}>
          <div><h1 style={{ margin: 0 }}>{title}</h1>{subtitle && <p className="muted" style={{ margin: "8px 0 0" }}>{subtitle}</p>}</div>
          {children}
        </div>
      </section>
    </main>
  );
}

/** Radio cards for choosing a role (works without JS). */
export function RolePicker({ name, roles, value }: { name: string; roles: { key: string; title: string; description: string }[]; value: string }) {
  return (
    <fieldset className="role-picker"><legend className="label">I am a</legend>
      {roles.map((r) => (
        <label key={r.key}>
          <input type="radio" name={name} value={r.key} defaultChecked={r.key === value} />
          <span className="role-card"><strong>{r.title}</strong><span className="xs muted">{r.description}</span></span>
        </label>
      ))}
    </fieldset>
  );
}
