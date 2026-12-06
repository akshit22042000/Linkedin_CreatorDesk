import { notFound } from "next/navigation";
import { requireCtx } from "@/server/auth/ctx";
import { mediaKit } from "@/server/services/creators";
import { taxonomy } from "@/server/services/taxonomy";
import { myLists } from "@/server/services/discovery";
import { brandCampaigns } from "@/server/services/campaigns";
import { MediaKitView } from "@/components/creator/MediaKitView";
import { ActionForm, Card, Submit } from "@/components/ui";
import { discoverBulkAction } from "../../discover/actions";

export default async function BrandCreatorView({ params }: { params: Promise<{ slug: string }> }) {
  const ctx = await requireCtx();
  const kit = await mediaKit((await params).slug);
  if (!kit) notFound();
  const [tax, lists, camps] = await Promise.all([taxonomy(), myLists(ctx), brandCampaigns(ctx, ctx.activeBrandId ? [ctx.activeBrandId] : [])]);
  const open = camps.filter((c) => c.c.status === "open" || c.c.status === "draft");
  return (
    <div className="stack">
      {ctx.seatRole !== "viewer" && (
        <Card flat>
          <ActionForm action={discoverBulkAction} className="row">
            <input type="hidden" name="ids" value={kit.creator.id} />
            <select className="select" name="campaignId" aria-label="Campaign" style={{ width: "auto" }}><option value="">Invite to campaign…</option>{open.map((c) => <option key={c.c.id} value={c.c.id}>{c.c.title}</option>)}</select>
            <input className="input" name="note" placeholder="Message with invite" aria-label="Invite message" style={{ width: 260 }} />
            <Submit size="sm" name="op" value="invite">Invite</Submit>
            <select className="select" name="listId" aria-label="List" style={{ width: "auto" }}><option value="">Save to list…</option>{lists.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select>
            <Submit size="sm" variant="secondary" name="op" value="list">Save</Submit>
          </ActionForm>
        </Card>
      )}
      <MediaKitView kit={kit} tax={tax} />
    </div>
  );
}
