"use server";
import { action } from "@/server/action";
import { all, bool, str } from "@/lib/form";
import { addToList, createList, deleteList, removeFromList } from "@/server/services/discovery";
import { invite } from "@/server/services/campaigns";

/** One action for the result toolbar: compare / invite / add to list. */
export const discoverBulkAction = action(async (ctx, fd) => {
  const ids = all(fd, "ids");
  if (!ids.length) return { error: "Select at least one creator" };
  const op = str(fd, "op");
  if (op === "compare") {
    if (ids.length > 4) return { error: "Compare up to 4 creators" };
    return { ok: true, redirect: `/brand/compare?${ids.map((i) => `ids=${i}`).join("&")}` };
  }
  if (op === "invite") {
    const cid = str(fd, "campaignId");
    if (!cid) return { error: "Pick a campaign" };
    const n = await invite(ctx, cid, ids, str(fd, "note") || undefined);
    return { ok: true, message: n ? `Invited ${n} creator(s)` : "Already invited" };
  }
  const listId = str(fd, "listId");
  if (!listId) return { error: "Pick a list" };
  for (const id of ids) await addToList(ctx, listId, id);
  return { ok: true, message: `Added ${ids.length} to list` };
});
export const createListAction = action(async (ctx, fd) => { await createList(ctx, str(fd, "name"), bool(fd, "crossClient")); return { ok: true, message: "List created" }; });
export const deleteListAction = action(async (ctx, fd) => { await deleteList(ctx, str(fd, "listId")); return { ok: true, message: "List deleted", redirect: "/brand/lists" }; });
export const removeFromListAction = action(async (ctx, fd) => { await removeFromList(ctx, str(fd, "listId"), str(fd, "creatorId")); return { ok: true, message: "Removed" }; });
