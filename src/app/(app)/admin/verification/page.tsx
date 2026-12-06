import { requireAdminCtx } from "@/server/auth/ctx";
import { verificationQueues } from "@/server/services/admin";
import { ActionForm, Badge, Card, Submit, Table } from "@/components/ui";
import { verifyBrandAction, verifyCreatorAction, featuredAction } from "../actions";
import { compact } from "@/lib/format";

function Toggle({ id, verified, action }: { id: string; verified: boolean; action: typeof verifyCreatorAction }) {
  return <ActionForm action={action} className="row"><input type="hidden" name="id" value={id} /><input type="hidden" name="verified" value={verified ? "0" : "1"} /><Submit size="sm" variant={verified ? "ghost" : "primary"}>{verified ? "Revoke" : "Verify"}</Submit></ActionForm>;
}

export default async function Verification() {
  const ctx = await requireAdminCtx();
  const q = await verificationQueues(ctx);
  return (
    <div className="stack">
      <div className="page-head"><div><h1>Verification</h1><p>Verify creators and brands; insight badges are under Insights.</p></div></div>
      <Card title="Creators"><Table rowKey={(r) => r.id} rows={q.creators} columns={[
        { key: "n", header: "Creator", render: (r) => <a href={`/kit/${r.slug}`} target="_blank">{r.name}</a> },
        { key: "f", header: "Followers", render: (r) => compact(r.followers) },
        { key: "l", header: "LinkedIn", render: (r) => <a href={r.linkedinUrl} target="_blank" rel="noreferrer">profile</a> },
        { key: "s", header: "Status", render: (r) => r.verified ? <Badge tone="success">Verified</Badge> : <Badge tone="warning">Pending</Badge> },
        { key: "a", header: "", render: (r) => <div className="row"><Toggle id={r.id} verified={r.verified} action={verifyCreatorAction} /><ActionForm action={featuredAction} className="row"><input type="hidden" name="kind" value="creator" /><input type="hidden" name="id" value={r.id} /><Submit size="sm" variant="ghost">Feature</Submit></ActionForm></div> },
      ]} /></Card>
      <Card title="Brands"><Table rowKey={(r) => r.id} rows={q.brands} columns={[
        { key: "n", header: "Brand", render: (r) => <>{r.name}<div className="xs muted">{r.legalName}</div></> },
        { key: "w", header: "Website", render: (r) => r.website ?? "—" },
        { key: "g", header: "GSTIN", render: (r) => r.hasGstin ? "Provided" : <span className="warning-text">Missing</span> },
        { key: "s", header: "Status", render: (r) => r.verified ? <Badge tone="success">Verified</Badge> : <Badge tone="warning">Pending</Badge> },
        { key: "a", header: "", render: (r) => <Toggle id={r.id} verified={r.verified} action={verifyBrandAction} /> },
      ]} /></Card>
    </div>
  );
}
