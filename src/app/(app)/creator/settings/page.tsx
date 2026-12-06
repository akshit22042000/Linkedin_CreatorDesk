import { requireCtx } from "@/server/auth/ctx";
import { actingCreator, maskedPayout } from "@/server/services/creators";
import { ActionForm, Card, Field, FileDrop, Input, Submit } from "@/components/ui";
import { savePayoutAction } from "../actions";
import { myManagerLinks } from "@/server/services/platform";
import { Badge } from "@/components/ui";
import { deleteAccountAction, managerAction } from "./privacy-actions";

export default async function Settings() {
  const ctx = await requireCtx();
  const c = ctx.creatorId ? await actingCreator(ctx) : null;
  const m = c ? maskedPayout(c) : null;
  const links = ctx.role === "creator" ? await myManagerLinks(ctx) : [];
  return (
    <div className="stack">
      <div className="page-head"><div><h1>Settings</h1><p>{ctx.user.email}</p></div></div>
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
