import type { Ctx } from "@/server/auth/ctx";
import { creatorsByIds } from "@/server/auth/ctx";

/** Talent managers choose which roster creator they're acting for (GET param `creator`). */
export async function CreatorPicker({ ctx, current, path }: { ctx: Ctx; current: string; path: string }) {
  if (ctx.creatorIds.length < 2 && ctx.role !== "manager") return null;
  const list = await creatorsByIds(ctx.creatorIds);
  return (
    <form action={path} className="row">
      <label className="small" htmlFor="creator">Acting for</label>
      <select id="creator" name="creator" className="select" defaultValue={current} style={{ width: "auto" }}>{list.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
      <button className="btn btn-secondary btn-sm">Switch</button>
    </form>
  );
}
