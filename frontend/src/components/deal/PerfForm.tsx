"use client";
import { useState, useTransition } from "react";
import { sendFiles } from "@/api/send-files";
import { ActionForm, Button, Input, Select, Submit } from "@/components/ui";
import type { ActionState } from "@/components/ui/ActionForm";

type Ext = { ok: true; fileUrl: string; insights: { impressions: number | null; engagements: number | null; editingSuspected: boolean; notes: string } | null; source: string; note?: string } | { ok: false; error: string };

export function PerfForm({ dealId, action, extract }: { dealId: string; action: (p: ActionState, fd: FormData) => Promise<ActionState>; extract: (fd: FormData) => Promise<Ext> }) {
  const [vals, setVals] = useState({ impressions: "", reactions: "", fileUrl: "", source: "self" });
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="stack">
      <div className="row">
        <input type="file" accept="image/*" id="perf-shot" aria-label="Analytics screenshot" />
        <Button type="button" size="sm" variant="secondary" disabled={pending} onClick={() => {
          const f = (document.getElementById("perf-shot") as HTMLInputElement).files?.[0];
          if (!f) { setMsg("Choose a screenshot first"); return; }
          const fd = new FormData(); fd.set("dealId", dealId); fd.set("shot", f);
          start(async () => {
            const sent = await sendFiles(fd);
            if ("error" in sent) { setMsg(sent.error); return; }
            const r = await extract(sent.fd);
            if (!r.ok) { setMsg(r.error); return; }
            setVals({ impressions: String(r.insights?.impressions ?? ""), reactions: String(r.insights?.engagements ?? ""), fileUrl: r.fileUrl, source: r.insights ? "screenshot" : "self" });
            setMsg(r.insights ? `Numbers extracted (${r.source}) — check them before saving.${r.insights.editingSuspected ? " ⚠ Possible editing detected." : ""}` : r.note ?? "Couldn't read numbers — screenshot attached, please type them in.");
          });
        }}>{pending ? "Reading…" : "✨ Extract from screenshot"}</Button>
      </div>
      {msg && <div className="alert">{msg}</div>}
      <ActionForm action={action} key={vals.fileUrl}>
        <input type="hidden" name="dealId" value={dealId} /><input type="hidden" name="fileUrl" value={vals.fileUrl} /><input type="hidden" name="source" value={vals.source} />
        <div className="grid-3">
          <Select label="Report" name="day" options={[{ value: "3", label: "T+3 days" }, { value: "7", label: "T+7 days" }]} />
          <Input label="Impressions" name="impressions" type="number" min={0} required defaultValue={vals.impressions} />
          <Input label="Reactions" name="reactions" type="number" min={0} defaultValue={vals.reactions} />
          <Input label="Comments" name="comments" type="number" min={0} />
          <Input label="Reposts" name="reposts" type="number" min={0} />
          <Input label="Link clicks" name="clicks" type="number" min={0} />
        </div>
        <div><Submit>Save report</Submit></div>
      </ActionForm>
    </div>
  );
}
