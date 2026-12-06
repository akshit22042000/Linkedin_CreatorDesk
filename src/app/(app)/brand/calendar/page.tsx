import { requireCtx } from "@/server/auth/ctx";
import { calendar } from "@/server/services/money";
import { Calendar } from "@/components/money/Calendar";

export default async function BrandCalendar() {
  const ctx = await requireCtx();
  const ids = ctx.activeBrandId ? [ctx.activeBrandId] : [...ctx.brandIds, ...ctx.viewerBrandIds];
  const ev = await calendar(ctx, "brand", ids);
  return <div className="stack"><div className="page-head"><div><h1>Content calendar</h1><p>Drafts, go-live dates and payments across your campaigns.</p></div></div><Calendar events={ev} /></div>;
}
