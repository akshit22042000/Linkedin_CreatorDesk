import { ActionForm, Card, ChatBubble, Submit, Textarea } from "@/components/ui";
import { thread, type LoadedDeal } from "@/server/services/deals";
import type { Ctx } from "@/server/auth/ctx";
import { messageAction } from "@/app/(app)/deals/[id]/actions";
import { formatDate } from "@/lib/format";

export async function Messages({ l, ctx }: { l: LoadedDeal; ctx: Ctx }) {
  const msgs = await thread(ctx, l.deal.id, "general");
  return (
    <Card title="Messages" actions={<span className="xs muted">Updates live</span>}>
      <div className="chat" style={{ maxHeight: 560, overflowY: "auto" }}>
        {msgs.length === 0 && <p className="muted small">Start the conversation — questions about the brief, assets, timing.</p>}
        {msgs.map(({ m, author, behalf }) => <ChatBubble key={m.id} author={<>{author ?? "System"}{behalf && <> on behalf of {behalf}</>}</>} when={formatDate(m.createdAt, true)} mine={m.authorUserId === ctx.user.id}>{m.body}</ChatBubble>)}
      </div>
      {l.canWrite && l.side !== "admin" && <ActionForm action={messageAction} reset className="stack-sm"><input type="hidden" name="dealId" value={l.deal.id} /><input type="hidden" name="channel" value="general" /><Textarea name="body" aria-label="Message" rows={2} required /><Submit size="sm">Send</Submit></ActionForm>}
    </Card>
  );
}
