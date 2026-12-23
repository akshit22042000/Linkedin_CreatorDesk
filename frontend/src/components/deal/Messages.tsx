import type { Ctx, DealTab, LoadedDeal } from "@/api/types";
import { ActionForm, Card, ChatBubble, Submit, Textarea } from "@/components/ui";
import { messageAction } from "@/app/(app)/deals/[id]/actions";
import { formatDate } from "@/shared/format";

export function Messages({ l, messages: msgs, ctx }: { l: LoadedDeal; messages: DealTab<"messages">; ctx: Ctx }) {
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
