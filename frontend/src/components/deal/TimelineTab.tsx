import type { DealTab } from "@/api/types";
import { Card, Timeline } from "@/components/ui";
import { STAGE_LABEL, type Stage } from "@/shared/lifecycle";
import { formatDate } from "@/shared/format";

export function TimelineTab({ rows }: { rows: DealTab<"timeline"> }) {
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
