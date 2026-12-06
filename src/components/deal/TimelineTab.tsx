import { Card, Timeline } from "@/components/ui";
import { timeline } from "@/server/services/deals";
import type { Ctx } from "@/server/auth/ctx";
import { STAGE_LABEL, type Stage } from "@/server/lifecycle";
import { formatDate } from "@/lib/format";

export async function TimelineTab({ dealId, ctx }: { dealId: string; ctx: Ctx }) {
  const rows = await timeline(ctx, dealId);
  return (
    <Card title="Activity timeline">
      <Timeline items={rows.map(({ a, actor, behalf }) => ({
        id: a.id, when: formatDate(a.createdAt, true),
        title: <>{a.toStage ? <>→ <strong>{STAGE_LABEL[a.toStage as Stage] ?? a.toStage}</strong></> : <strong>{a.type.replace(/_/g, " ")}</strong>} <span className="small muted">by {actor ?? "system"}{behalf && ` on behalf of ${behalf}`}</span></>,
        body: a.note,
      }))} />
    </Card>
  );
}
