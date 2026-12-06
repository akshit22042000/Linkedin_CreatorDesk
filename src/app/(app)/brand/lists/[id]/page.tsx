import { requireCtx } from "@/server/auth/ctx";
import { listDetail } from "@/server/services/discovery";
import { taxonomy } from "@/server/services/taxonomy";
import { ActionForm, EmptyState, Submit } from "@/components/ui";
import { CreatorCard } from "@/components/brand/CreatorRow";
import { deleteListAction, discoverBulkAction, removeFromListAction } from "../../discover/actions";

export default async function ListDetail({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCtx();
  const { id } = await params;
  const [{ list, rows }, tax] = await Promise.all([listDetail(ctx, id), taxonomy()]);
  return (
    <div className="stack">
      <div className="page-head"><div><h1>{list.name}</h1><p>{rows.length} creators</p></div>
        <ActionForm action={deleteListAction} className="row" confirm="Delete this list?"><input type="hidden" name="listId" value={list.id} /><Submit variant="ghost" size="sm">Delete list</Submit></ActionForm></div>
      {rows.length === 0 ? <EmptyState title="Empty list" body="Save creators here from Discover." /> : (
        <>
          <ActionForm action={discoverBulkAction} className="stack">
            <div className="row"><Submit variant="secondary" size="sm" name="op" value="compare">Compare selected (≤4)</Submit></div>
            <div className="grid-auto">{rows.map((r) => <CreatorCard key={r.creator.id} r={r} tax={tax} selectable />)}</div>
          </ActionForm>
          <div className="row">{rows.map((r) => <ActionForm key={r.creator.id} action={removeFromListAction} className="row"><input type="hidden" name="listId" value={list.id} /><input type="hidden" name="creatorId" value={r.creator.id} /><Submit size="sm" variant="ghost">Remove {r.creator.name.split(" ")[0]}</Submit></ActionForm>)}</div>
        </>
      )}
    </div>
  );
}
