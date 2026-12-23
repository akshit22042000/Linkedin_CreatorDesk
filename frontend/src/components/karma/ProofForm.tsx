"use client";
import { useState } from "react";
import { ActionForm, FileDrop, Input, Submit, Textarea } from "@/components/ui";
import type { ActionState } from "@/components/ui/ActionForm";

export function ProofForm({ postId, action, done, minWords, pts }: { postId: string; action: (p: ActionState, fd: FormData) => Promise<ActionState>; done: string[]; minWords: number; pts: Record<string, number> }) {
  const types = (["like", "comment", "repost"] as const).filter((t) => !done.includes(t));
  const [type, setType] = useState<string>(types[0] ?? "like");
  const [text, setText] = useState("");
  if (!types.length) return <p className="xs muted">You&apos;ve submitted every engagement type for this post.</p>;
  const n = text.trim().split(/\s+/).filter(Boolean).length;
  return (
    <ActionForm action={action} reset className="stack-sm">
      <input type="hidden" name="postId" value={postId} />
      <div className="row" role="radiogroup" aria-label="Engagement type">
        {types.map((t) => <label key={t} className="chip" aria-checked={type === t} role="radio"><input type="radio" name="type" value={t} checked={type === t} onChange={() => setType(t)} style={{ display: "none" }} />{t === "repost" ? "Repost with thoughts" : t[0]!.toUpperCase() + t.slice(1)} · +{pts[t]}</label>)}
      </div>
      {type === "comment" && <Textarea name="commentText" rows={3} label={`Paste the comment you wrote (${n}/${minWords}+ words)`} value={text} onChange={(e) => setText(e.target.value)} required />}
      <Input name="proofUrl" type="url" label={type === "like" ? "Link to the post (optional if you add a screenshot)" : "Permalink to your comment / repost"} placeholder="https://www.linkedin.com/feed/update/…?commentUrn=…" />
      <FileDrop name="screenshot" accept="image/*" label="…or attach a screenshot" />
      <div><Submit size="sm">Submit proof</Submit></div>
    </ActionForm>
  );
}
