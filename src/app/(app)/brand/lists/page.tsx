import Link from "next/link";
import { requireCtx } from "@/server/auth/ctx";
import { myLists } from "@/server/services/discovery";
import { ActionForm, Badge, Card, Checkbox, EmptyState, Input, Submit } from "@/components/ui";
import { createListAction } from "../discover/actions";

export default async function Lists() {
  const ctx = await requireCtx();
  const lists = await myLists(ctx);
  return (
    <div className="stack">
      <div className="page-head"><div><h1>Creator lists</h1><p>Shortlists you can reuse across campaigns{ctx.orgKind === "agency" ? " — cross-client lists are shared by all your client workspaces" : ""}.</p></div></div>
      {ctx.seatRole !== "viewer" && <Card flat><ActionForm action={createListAction} reset className="row"><Input name="name" placeholder="List name" aria-label="List name" required />{ctx.orgKind === "agency" && <Checkbox name="crossClient" label="Cross-client" />}<Submit size="sm">Create list</Submit></ActionForm></Card>}
      {lists.length === 0 ? <EmptyState title="No lists yet" body="Create one, then save creators from Discover." /> : (
        <div className="grid-auto">{lists.map((l) => <Link key={l.id} href={`/brand/lists/${l.id}`} className="card card-link"><strong>{l.name}</strong><div className="small muted">{l.creatorIds.length} creators {l.brandId == null && <Badge tone="accent">cross-client</Badge>}</div></Link>)}</div>
      )}
    </div>
  );
}
