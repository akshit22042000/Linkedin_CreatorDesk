import { requireCtx } from "@/server/auth/ctx";
import { actingCreator, maskedPayout } from "@/server/services/creators";
import { ActionForm, Card, Field, FileDrop, Input, Submit } from "@/components/ui";
import { savePayoutAction } from "../actions";

export default async function Settings() {
  const ctx = await requireCtx();
  const c = ctx.creatorId ? await actingCreator(ctx) : null;
  const m = c ? maskedPayout(c) : null;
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
    </div>
  );
}
