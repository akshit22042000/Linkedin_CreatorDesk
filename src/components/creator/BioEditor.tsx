"use client";
import { useState, useTransition } from "react";
import { ActionForm, Button, Submit, Textarea } from "@/components/ui";
import type { ActionState } from "@/components/ui/ActionForm";

export function BioEditor({ bio, positioning, save, generate, creatorId }: { bio: string; positioning: string; save: (p: ActionState, fd: FormData) => Promise<ActionState>; generate: (creatorId?: string) => Promise<{ bio: string; positioning: string; source: string; note?: string }>; creatorId?: string }) {
  const [b, setB] = useState(bio);
  const [p, setP] = useState(positioning);
  const [note, setNote] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <ActionForm action={save}>
      {creatorId && <input type="hidden" name="creatorId" value={creatorId} />}
      <Textarea label="Bio" name="bio" value={b} onChange={(e) => setB(e.target.value)} maxLength={1500} />
      <Textarea label="Positioning (what brands get)" name="positioning" value={p} onChange={(e) => setP(e.target.value)} maxLength={400} />
      {note && <div className="alert">{note}</div>}
      <div className="row">
        <Button type="button" variant="secondary" disabled={pending} onClick={() => start(async () => { const r = await generate(creatorId); setB(r.bio); setP(r.positioning); setNote(r.source === "ai" ? "AI draft inserted — edit before saving." : r.note ?? "Rule-based draft inserted."); })}>{pending ? "Writing…" : "✨ Write with AI"}</Button>
        <Submit>Save copy</Submit>
      </div>
    </ActionForm>
  );
}
