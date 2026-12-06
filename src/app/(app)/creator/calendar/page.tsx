import { requireCtx } from "@/server/auth/ctx";
import { calendar } from "@/server/services/money";
import { Calendar } from "@/components/money/Calendar";

export default async function CreatorCalendar() {
  const ctx = await requireCtx();
  const ev = await calendar(ctx, "creator", ctx.creatorIds);
  return <div className="stack"><div className="page-head"><div><h1>Calendar</h1><p>Your draft deadlines, go-live dates and expected payments.</p></div></div><Calendar events={ev} /></div>;
}
