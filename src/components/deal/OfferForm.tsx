"use client";
import { useState, useTransition } from "react";
import { ActionForm, Button, Checkbox, Input, Submit, Textarea } from "@/components/ui";
import type { ActionState } from "@/components/ui/ActionForm";

type D = { postType: string; qty: number; price: number };
type M = { label: string; pct: number; due: string };
export type OfferInit = { deliverables: D[]; timeline: string; revisionRounds: number; usageRights: string; exclusivity: string; tlaPermission: boolean; milestones: M[] };

export function OfferForm({ dealId, action, init, postTypes, helper, title }: {
  dealId: string; action: (p: ActionState, fd: FormData) => Promise<ActionState>; init: OfferInit; postTypes: { value: string; label: string }[]; title: string;
  helper: (dealId: string, d: { postType: string; qty: number }[]) => Promise<{ suggested: number; low: number; high: number; rationale: string; source: string; note?: string }>;
}) {
  const [d, setD] = useState<D[]>(init.deliverables);
  const [m, setM] = useState<M[]>(init.milestones);
  const [hint, setHint] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const total = d.reduce((a, x) => a + x.qty * x.price, 0);
  const pctSum = m.reduce((a, x) => a + Number(x.pct || 0), 0);
  const upd = <T,>(arr: T[], i: number, patch: Partial<T>) => arr.map((x, k) => (k === i ? { ...x, ...patch } : x));
  const inr = (p: number) => `₹${(p / 100).toLocaleString("en-IN")}`;
  return (
    <ActionForm action={action}>
      <input type="hidden" name="dealId" value={dealId} />
      <h3>{title}</h3>
      <div className="stack-sm">
        <span className="label">Deliverables (price per item, ₹)</span>
        {d.map((x, i) => (
          <div key={i} className="row">
            <select className="select" name="dType" value={x.postType} onChange={(e) => setD(upd(d, i, { postType: e.target.value }))} aria-label="Post type" style={{ maxWidth: 240 }}>{postTypes.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}</select>
            <input className="input" name="dQty" type="number" min={1} value={x.qty} onChange={(e) => setD(upd(d, i, { qty: Number(e.target.value) }))} aria-label="Qty" style={{ width: 80 }} />
            <input className="input" name="dPrice" type="number" min={0} value={x.price} onChange={(e) => setD(upd(d, i, { price: Number(e.target.value) }))} aria-label="Price per item (₹)" style={{ width: 140 }} />
            <Button type="button" variant="ghost" size="sm" onClick={() => setD(d.filter((_, k) => k !== i))} disabled={d.length === 1}>✕</Button>
          </div>
        ))}
        <div className="row"><Button type="button" size="sm" variant="secondary" onClick={() => setD([...d, { postType: postTypes[0]!.value, qty: 1, price: 0 }])}>+ Deliverable</Button>
          <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => start(async () => { const r = await helper(dealId, d.map(({ postType, qty }) => ({ postType, qty }))); setHint(`Fair price ≈ ${inr(r.suggested)} (range ${inr(r.low)}–${inr(r.high)}). ${r.rationale}${r.note ? ` (${r.note})` : ""}`); })}>{pending ? "Thinking…" : "✨ Suggest a fair price"}</Button>
          <strong className="small">Total ₹{total.toLocaleString("en-IN")}</strong></div>
        {hint && <div className="alert">{hint}</div>}
      </div>
      <div className="grid-2">
        <Input label="Timeline" name="timeline" defaultValue={init.timeline} />
        <Input label="Revision rounds" name="revisionRounds" type="number" min={0} max={10} defaultValue={init.revisionRounds} />
        <Input label="Usage rights" name="usageRights" defaultValue={init.usageRights} />
        <Input label="Exclusivity" name="exclusivity" defaultValue={init.exclusivity} />
      </div>
      <Checkbox name="tlaPermission" defaultChecked={init.tlaPermission} label="Thought Leader Ads permission (brand may boost the creator's post)" />
      <div className="stack-sm">
        <span className="label">Payment milestones <span className={pctSum === 100 ? "success-text" : "danger-text"}>({pctSum}%)</span></span>
        {m.map((x, i) => (
          <div key={i} className="row">
            <input className="input" name="mLabel" value={x.label} onChange={(e) => setM(upd(m, i, { label: e.target.value }))} aria-label="Milestone" style={{ maxWidth: 200 }} />
            <input className="input" name="mPct" type="number" min={0} max={100} value={x.pct} onChange={(e) => setM(upd(m, i, { pct: Number(e.target.value) }))} aria-label="%" style={{ width: 80 }} />
            <input className="input" name="mDue" value={x.due} onChange={(e) => setM(upd(m, i, { due: e.target.value }))} aria-label="When due" placeholder="on lock / net 15 after live" />
            <Button type="button" variant="ghost" size="sm" onClick={() => setM(m.filter((_, k) => k !== i))} disabled={m.length === 1}>✕</Button>
          </div>
        ))}
        <div><Button type="button" size="sm" variant="secondary" onClick={() => setM([...m, { label: "Milestone", pct: 0, due: "" }])}>+ Milestone</Button></div>
      </div>
      <Textarea label="Note" name="note" rows={2} />
      <div><Submit>Send offer</Submit></div>
    </ActionForm>
  );
}
