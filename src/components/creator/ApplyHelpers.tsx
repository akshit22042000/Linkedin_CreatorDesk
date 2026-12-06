"use client";
import { useState, useTransition } from "react";
import { Badge, Button, Textarea } from "@/components/ui";

export function PitchField({ gen, creatorId, campaignId }: { gen: (c: string | undefined, k: string) => Promise<{ pitch: string; source: string; note?: string }>; creatorId?: string; campaignId: string }) {
  const [v, setV] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="stack-sm">
      <Textarea label="Pitch note" name="pitch" value={v} onChange={(e) => setV(e.target.value)} required minLength={20} rows={5} placeholder="Why you, and one content idea" />
      <div className="row"><Button type="button" size="sm" variant="secondary" disabled={pending} onClick={() => start(async () => { const r = await gen(creatorId, campaignId); setV(r.pitch); setNote(r.source === "ai" ? "AI draft — make it yours." : r.note ?? "Template draft — make it yours."); })}>{pending ? "Writing…" : "✨ Draft with AI"}</Button>{note && <span className="xs muted">{note}</span>}</div>
    </div>
  );
}

export function MatchExplain({ explain, creatorId, campaignId }: { explain: (c: string | undefined, k: string) => Promise<{ score: number; reason: string; source: string }>; creatorId?: string; campaignId: string }) {
  const [r, setR] = useState<{ score: number; reason: string; source: string } | null>(null);
  const [pending, start] = useTransition();
  return r ? <div className="alert">Match {r.score}/100 — {r.reason} <Badge>{r.source}</Badge></div>
    : <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => start(async () => setR(await explain(creatorId, campaignId)))}>{pending ? "Analysing…" : "✨ Explain my match"}</Button>;
}
