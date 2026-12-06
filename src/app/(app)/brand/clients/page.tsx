import { requireCtx } from "@/server/auth/ctx";
import { orgBrands } from "@/server/services/brands";
import { BrandForm } from "@/components/BrandForm";
import { ActionForm, Card, EmptyState, Input, Submit } from "@/components/ui";
import { addViewerAction, saveBrandAction, shareTokenAction } from "../actions";

export default async function Clients() {
  const ctx = await requireCtx();
  const list = await orgBrands(ctx);
  const base = process.env.APP_URL ?? "http://localhost:3000";
  return (
    <div className="stack">
      <div className="page-head"><div><h1>Client brands</h1><p>Each client gets its own workspace. Switch with the brand switcher at the top.</p></div></div>
      {list.length === 0 && <EmptyState title="No clients yet" body="Add your first client brand below." />}
      <div className="grid-2">
        {list.map((b) => (
          <Card key={b.id} title={b.displayName}>
            <p className="small muted">{b.legalName} · {b.industry}</p>
            <div className="stack-sm">
              <span className="small bold">Client view-only report link</span>
              {b.shareToken ? <code className="xs" style={{ wordBreak: "break-all" }}>{base}/share/{b.shareToken}</code> : <span className="xs muted">Not created yet</span>}
              <ActionForm action={shareTokenAction} className="row"><input type="hidden" name="brandId" value={b.id} /><Submit variant="secondary" size="sm">{b.shareToken ? "Rotate link" : "Create link"}</Submit></ActionForm>
              <ActionForm action={addViewerAction} className="row" reset><input type="hidden" name="brandId" value={b.id} /><Input name="email" type="email" placeholder="client@brand.com" aria-label="Client email" required /><Submit variant="secondary" size="sm">Give view access</Submit></ActionForm>
            </div>
          </Card>
        ))}
      </div>
      <Card title="Add a client brand"><BrandForm action={saveBrandAction} /></Card>
    </div>
  );
}
