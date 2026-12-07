import { requireCtx } from "@/server/auth/ctx";
import { actingCreator, maskedPayout } from "@/server/services/creators";
import { ActionForm, Card, Field, FileDrop, Input, Submit } from "@/components/ui";
import { savePayoutAction } from "../actions";
import { myManagerLinks } from "@/server/services/platform";
import { Badge } from "@/components/ui";
import { deleteAccountAction, managerAction } from "./privacy-actions";
import { changePasswordAction, resendVerificationAction, savePrefsAction } from "./account-actions";
import { NOTIF_CATEGORIES } from "@/lib/notif-categories";
import { wants } from "@/server/notify";
import { linkedinEnabled } from "@/server/auth/linkedin";
import { emailConfigured, appUrl } from "@/server/email";
import { CopyField } from "@/components/ui/CopyField";
import { db } from "@/server/db/client";
import { users } from "@/server/db/schema";
import { desc, eq } from "drizzle-orm";

export default async function Settings({ searchParams }: { searchParams: Promise<{ linkedin?: string; error?: string }> }) {
  const sp = await searchParams;
  const ctx = await requireCtx();
  const c = ctx.creatorId ? await actingCreator(ctx) : null;
  const m = c ? maskedPayout(c) : null;
  const links = ctx.role === "creator" ? await myManagerLinks(ctx) : [];
  const referred = await db.select({ name: users.name, role: users.role, createdAt: users.createdAt }).from(users).where(eq(users.referredBy, ctx.user.id)).orderBy(desc(users.createdAt)).limit(20);
  return (
    <div className="stack">
      <div className="page-head"><div><div className="eyebrow">Account</div><h1>Settings</h1><p>{ctx.user.email}</p></div></div>
      {sp.error && <div className="alert alert-danger">{sp.error}</div>}
      {sp.linkedin && <div className="alert alert-success">LinkedIn account connected.</div>}
      <div className="grid-2">
        <Card title="Sign-in & security">
          <div className="stack">
            <div className="row-between"><div><div className="small" style={{ fontWeight: 600 }}>Email</div><div className="xs muted">{ctx.user.email}</div></div>
              {ctx.user.emailVerifiedAt ? <Badge tone="success">Confirmed</Badge> : <ActionForm action={resendVerificationAction} className="row"><Badge tone="warning">Not confirmed</Badge><Submit size="sm" variant="secondary">Send link</Submit></ActionForm>}</div>
            <div className="row-between"><div><div className="small" style={{ fontWeight: 600 }}>LinkedIn</div><div className="xs muted">{ctx.user.linkedinVerifiedAt ? `Connected ${new Date(ctx.user.linkedinVerifiedAt).toLocaleDateString("en-IN")} via LinkedIn's official sign-in` : "Prove you own your LinkedIn account. Read-only: we never post or scrape."}</div></div>
              {ctx.user.linkedinVerifiedAt ? <Badge tone="accent">✓ Connected</Badge> : linkedinEnabled() ? <a className="btn btn-secondary btn-sm" href="/api/auth/linkedin?mode=connect">Connect</a> : <span className="xs muted">Not configured</span>}</div>
            <details>
              <summary className="small" style={{ fontWeight: 600 }}>{ctx.user.passwordHash ? "Change password" : "Set a password"}</summary>
              <ActionForm action={changePasswordAction} reset className="stack-sm">
                {ctx.user.passwordHash && <Input label="Current password" name="current" type="password" required autoComplete="current-password" />}
                <Input label="New password" name="password" type="password" minLength={8} required autoComplete="new-password" />
                <Input label="Confirm new password" name="confirm" type="password" minLength={8} required autoComplete="new-password" />
                <div><Submit size="sm">Save password</Submit></div>
              </ActionForm>
            </details>
          </div>
        </Card>
        <Card title="Invite people" subtitle="Know a creator or brand who'd fit? Share your personal link.">
          <div className="stack-sm">
            {ctx.user.referralCode ? <CopyField value={`${appUrl()}/signup?ref=${ctx.user.referralCode}`} /> : <p className="small muted">Your invite link will appear here.</p>}
            {referred.length > 0 ? <div className="stack-sm"><span className="small" style={{ fontWeight: 600 }}>{referred.length} joined through your link</span>{referred.map((r, i) => <div key={i} className="row-between xs"><span>{r.name}</span><span className="muted">{r.role} · {new Date(r.createdAt).toLocaleDateString("en-IN")}</span></div>)}</div> : <p className="xs muted">Nobody has joined through your link yet.</p>}
            <p className="xs muted">There are no cash rewards or Karma for referrals.</p>
          </div>
        </Card>
      </div>
      <Card title="Notifications" subtitle={emailConfigured() ? "In-app alerts are always on. Choose what also reaches your inbox or WhatsApp." : "In-app alerts are always on. Email delivery isn't configured on this server yet, so emails are only logged."}>
        <ActionForm action={savePrefsAction}>
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Type</th><th style={{ width: 90 }}>Email</th><th style={{ width: 110 }}>WhatsApp</th></tr></thead>
            <tbody>{NOTIF_CATEGORIES.map((c) => (
              <tr key={c.key}><td><div style={{ fontWeight: 600 }}>{c.label}</div><div className="xs muted">{c.hint}</div></td>
                <td><input type="checkbox" name={`${c.key}_email`} defaultChecked={wants(ctx.user.notifPrefs ?? {}, c.key, "email")} aria-label={`${c.label} by email`} /></td>
                <td><input type="checkbox" name={`${c.key}_whatsapp`} defaultChecked={wants(ctx.user.notifPrefs ?? {}, c.key, "whatsapp")} aria-label={`${c.label} on WhatsApp`} /></td></tr>
            ))}</tbody>
          </table></div>
          <div className="grid-2"><Input label="WhatsApp number" name="phone" type="tel" placeholder="+91 98765 43210" defaultValue={ctx.user.phone ?? ""} hint="Only used for alerts you switch on above." /></div>
          <div><Submit>Save preferences</Submit></div>
        </ActionForm>
      </Card>
      {c && m && (
        <Card title="Tax & payout details">
          <dl className="kv" style={{ marginBottom: "var(--space-4)" }}><dt>PAN</dt><dd className="mono">{m.pan}</dd><dt>GSTIN</dt><dd className="mono">{m.gstin}</dd><dt>Bank</dt><dd className="mono">{m.bank}</dd><dt>UPI</dt><dd className="mono">{m.upi}</dd></dl>
          <p className="xs muted">Stored encrypted (AES-256-GCM). Leave a field blank to keep the current value.</p>
          <ActionForm action={savePayoutAction} reset>
            <div className="grid-2">
              <Input label="PAN" name="pan" placeholder="ABCDE1234F" /><Input label="GSTIN" name="gstin" />
              <Input label="Account holder" name="accountName" /><Input label="Account number" name="accountNumber" inputMode="numeric" />
              <Input label="IFSC" name="ifsc" /><Input label="Bank name" name="bankName" /><Input label="UPI ID" name="upi" />
            </div>
            <Field label="Invoice signature (image)"><FileDrop name="signature" accept="image/png,image/jpeg" /></Field>
            <div><Submit>Update payout details</Submit></div>
          </ActionForm>
        </Card>
      )}
      {ctx.role === "creator" && (
        <Card title="Talent manager">
          {links.length === 0 ? <p className="small muted">No manager linked. A talent manager can invite you from their roster.</p> : links.map((x) => (
            <div key={x.l.id} className="row-between" style={{ padding: "6px 0" }}>
              <div className="small"><strong>{x.manager}</strong> ({x.email}) · commission {x.l.commissionPct}% <Badge tone={x.l.status === "accepted" ? "success" : "warning"}>{x.l.status}</Badge></div>
              <ActionForm action={managerAction} className="row"><input type="hidden" name="id" value={x.l.id} />
                {x.l.status === "pending" ? <><Submit size="sm" name="decision" value="accept">Accept</Submit><Submit size="sm" variant="ghost" name="decision" value="decline">Decline</Submit></> : <Submit size="sm" variant="ghost" name="decision" value="revoke">Remove manager</Submit>}
              </ActionForm>
            </div>
          ))}
          <p className="xs muted">Managers can apply, negotiate, submit drafts and raise invoices for you. Every action is logged as on your behalf.</p>
        </Card>
      )}
      <Card title="Privacy & your data (DPDP Act, 2023)">
        <p className="small">You consented to processing on {ctx.user.consentAt ? new Date(ctx.user.consentAt).toLocaleDateString("en-IN") : "signup"}. We never scrape LinkedIn or act on LinkedIn for you. See the <a href="/privacy">privacy notice</a>.</p>
        <div className="row"><a className="btn btn-secondary btn-sm" href="/api/me/export">Download my data (JSON)</a></div>
        <details style={{ marginTop: 12 }}>
          <summary className="small danger-text">Delete my account</summary>
          <ActionForm action={deleteAccountAction} confirm="This permanently anonymises your account. Continue?" className="stack-sm">
            <p className="xs muted">Your profile, payout details and comments are erased and you are signed out. Invoices and payment records are kept in anonymised form where tax law requires. Active deals must be finished or cancelled first.</p>
            <Input name="confirmEmail" label="Type your email to confirm" required autoComplete="off" />
            <div><Submit variant="danger">Delete account</Submit></div>
          </ActionForm>
        </details>
      </Card>
    </div>
  );
}
