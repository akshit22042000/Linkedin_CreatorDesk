"use client";
import type { Brief } from "@/api/types";
import { useState, useTransition } from "react";
import { sendFiles } from "@/api/send-files";
import { ActionForm, Button, Checkbox, FileDrop, Input, Select, Stepper, Submit, Textarea, Field } from "@/components/ui";
import type { ActionState } from "@/components/ui/ActionForm";

type Opt = { value: string; label: string };
export type BuilderInitial = {
  id?: string; title?: string; objective?: string; description?: string; niches?: string[]; creatorCount?: number; budgetTotal?: number | null; budgetMin?: number | null; budgetMax?: number | null;
  postTypes?: string[]; applicationClose?: string; draftDue?: string; liveStart?: string; liveEnd?: string; deliverables?: { postType: string; qty: number }[];
  usageRights?: string; exclusivity?: string; paymentTerms?: string; brief?: Brief; visibility?: string; briefFileUrl?: string | null;
};
const STEPS = ["Basics", "Budget & deliverables", "Timeline & terms", "Brief", "Review"];
const TERMS = ["50% advance, 50% on live", "100% on live (net 15)", "Net 30 after invoice", "Net 15 after invoice", "Milestones per deliverable"];
const rup = (p?: number | null) => (p == null ? "" : String(p / 100));
const j = (a?: string[]) => (a ?? []).join("\n");

export function CampaignBuilder({ save, parse, init, niches, postTypes, objectives }: {
  save: (p: ActionState, fd: FormData) => Promise<ActionState>;
  parse: (fd: FormData) => Promise<{ ok: true; brief: Brief; missing: string[]; source: string; note?: string } | { ok: false; error: string }>;
  init: BuilderInitial; niches: Opt[]; postTypes: Opt[]; objectives: Opt[];
}) {
  const [step, setStep] = useState(0);
  const [brief, setBrief] = useState<Brief>(init.brief ?? { keyMessages: [], cta: "", links: [], hashtags: [], mentions: [], dos: [], donts: [], disclosure: "#ad" });
  const [briefKey, setBriefKey] = useState(0);
  const [missing, setMissing] = useState<string[] | null>(null);
  const [aiNote, setAiNote] = useState<string | null>(null);
  const [deliv, setDeliv] = useState(init.deliverables?.length ? init.deliverables : [{ postType: postTypes[0]?.value ?? "", qty: 1 }]);
  const [pending, start] = useTransition();

  const runHelper = (form: HTMLFormElement | null) => {
    if (!form) return;
    const fd = new FormData();
    const f = (form.elements.namedItem("briefFile") as HTMLInputElement | null)?.files?.[0];
    if (f) fd.set("briefFile", f);
    fd.set("briefText", (form.elements.namedItem("briefText") as HTMLTextAreaElement | null)?.value ?? "");
    start(async () => {
      const sent = await sendFiles(fd);
      if ("error" in sent) { setAiNote(sent.error); setMissing(null); return; }
      const r = await parse(sent.fd);
      if (!r.ok) { setAiNote(r.error); setMissing(null); return; }
      setBrief(r.brief); setBriefKey((k) => k + 1); setMissing(r.missing);
      setAiNote(r.source === "ai" ? "Fields filled by AI — review before publishing." : r.note ?? "Fields filled by rule-based parsing — review before publishing.");
    });
  };

  return (
    <ActionForm action={save}>
      {(state) => (
        <>
          <Stepper steps={STEPS} current={step} />
          {init.id && <input type="hidden" name="id" value={init.id} />}
          {init.briefFileUrl && <input type="hidden" name="existingBriefFileUrl" value={init.briefFileUrl} />}
          <section hidden={step !== 0} className="stack">
            <Input label="Campaign title" name="title" required minLength={4} defaultValue={init.title} />
            <Select label="Objective" name="objective" options={objectives} defaultValue={init.objective ?? "awareness"} />
            <Textarea label="Description" name="description" defaultValue={init.description} />
            <Field label="Niches"><div className="chips">{niches.map((o) => <label key={o.value}><input className="chip-input" type="checkbox" name="niches" value={o.value} defaultChecked={init.niches?.includes(o.value)} /><span className="chip">{o.label}</span></label>)}</div></Field>
            <Select label="Visibility" name="visibility" defaultValue={init.visibility ?? "both"} options={[{ value: "both", label: "Public + invite" }, { value: "public", label: "Public — creators can apply" }, { value: "invite", label: "Invite-only" }]} />
          </section>
          <section hidden={step !== 1} className="stack">
            <div className="grid-4">
              <Input label="Creators needed" name="creatorCount" type="number" min={1} defaultValue={init.creatorCount ?? 3} />
              <Input label="Total budget (₹)" name="budgetTotal" type="number" min={0} defaultValue={rup(init.budgetTotal)} />
              <Input label="Per creator min (₹)" name="budgetMin" type="number" min={0} defaultValue={rup(init.budgetMin)} />
              <Input label="Per creator max (₹)" name="budgetMax" type="number" min={0} defaultValue={rup(init.budgetMax)} />
            </div>
            <Field label="Post types"><div className="chips">{postTypes.map((o) => <label key={o.value}><input className="chip-input" type="checkbox" name="postTypes" value={o.value} defaultChecked={init.postTypes?.includes(o.value)} /><span className="chip">{o.label}</span></label>)}</div></Field>
            <Field label="Deliverables per creator">
              <div className="stack-sm">
                {deliv.map((d, i) => (
                  <div key={i} className="row">
                    <select className="select" name="dType" value={d.postType} onChange={(e) => setDeliv(deliv.map((x, k) => (k === i ? { ...x, postType: e.target.value } : x)))} aria-label="Post type" style={{ maxWidth: 280 }}>{postTypes.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
                    <input className="input" name="dQty" type="number" min={1} value={d.qty} onChange={(e) => setDeliv(deliv.map((x, k) => (k === i ? { ...x, qty: Number(e.target.value) } : x)))} aria-label="Quantity" style={{ maxWidth: 90 }} />
                    <Button type="button" variant="ghost" size="sm" onClick={() => setDeliv(deliv.filter((_, k) => k !== i))} disabled={deliv.length === 1}>Remove</Button>
                  </div>
                ))}
                <div><Button type="button" variant="secondary" size="sm" onClick={() => setDeliv([...deliv, { postType: postTypes[0]?.value ?? "", qty: 1 }])}>+ Add deliverable</Button></div>
              </div>
            </Field>
          </section>
          <section hidden={step !== 2} className="stack">
            <div className="grid-4">
              <Input label="Applications close" name="applicationClose" type="date" defaultValue={init.applicationClose} />
              <Input label="Draft due" name="draftDue" type="date" defaultValue={init.draftDue} />
              <Input label="Go-live window start" name="liveStart" type="date" defaultValue={init.liveStart} />
              <Input label="Go-live window end" name="liveEnd" type="date" defaultValue={init.liveEnd} />
            </div>
            <div className="grid-2">
              <Input label="Usage rights" name="usageRights" placeholder="e.g. 3 months organic + paid amplification" defaultValue={init.usageRights} />
              <Input label="Exclusivity" name="exclusivity" placeholder="e.g. No competing fintech for 30 days" defaultValue={init.exclusivity} />
            </div>
            <Input label="Payment terms" name="paymentTerms" list="terms" defaultValue={init.paymentTerms ?? TERMS[0]} />
            <datalist id="terms">{TERMS.map((t) => <option key={t} value={t} />)}</datalist>
          </section>
          <section hidden={step !== 3} className="stack">
            <div className="card card-flat stack">
              <strong>AI brief helper</strong>
              <p className="small muted">Upload a brief (PDF/TXT) or paste it; we&apos;ll fill the fields below and flag missing info. Nothing is saved until you submit.</p>
              <FileDrop name="briefFile" accept=".pdf,.txt,.md,.doc,.docx" label={init.briefFileUrl ? "Replace brief file" : "Upload brief (PDF / Doc)"} />
              <Textarea name="briefText" aria-label="Paste brief text" placeholder="…or paste the brief text here" rows={4} />
              <div><Button type="button" variant="secondary" disabled={pending} onClick={(e) => runHelper(e.currentTarget.form)}>{pending ? "Reading brief…" : "✨ Fill fields from brief"}</Button></div>
              {aiNote && <div className="alert">{aiNote}</div>}
              {missing && (missing.length ? <div className="alert alert-warning">Missing: {missing.join(" · ")}</div> : <div className="alert alert-success">No obvious gaps found.</div>)}
            </div>
            <div key={briefKey} className="grid-2">
              <Textarea label="Key messages (one per line)" name="keyMessages" defaultValue={j(brief.keyMessages)} />
              <Textarea label="Do's" name="dos" defaultValue={j(brief.dos)} />
              <Input label="Call to action" name="cta" defaultValue={brief.cta} />
              <Input label="Disclosure label" name="disclosure" defaultValue={brief.disclosure || "#ad"} hint="ASCI requires ad disclosure on influencer posts" />
              <Textarea label="Hashtags" name="hashtags" defaultValue={j(brief.hashtags)} />
              <Textarea label="Mentions" name="mentions" defaultValue={j(brief.mentions)} />
              <Textarea label="Links" name="links" defaultValue={j(brief.links)} />
              <Textarea label="Don'ts" name="donts" defaultValue={j(brief.donts)} />
            </div>
          </section>
          <section hidden={step !== 4} className="stack">
            <p>Review each step, then save as a draft or publish. Published public campaigns appear in the marketplace (Gold+ Karma creators see them 24h early).</p>
            <Checkbox name="confirmGuidelines" defaultChecked label="Brand guidelines (tone, banned words, competitors) will be applied to every compliance check" />
          </section>
          {state?.error && <div className="alert alert-danger">{state.error}</div>}
          <div className="row-between">
            <Button type="button" variant="secondary" onClick={() => setStep(Math.max(0, step - 1))} disabled={step === 0}>Back</Button>
            <div className="row">
              <Submit variant="secondary" name="intent" value="draft">Save draft</Submit>
              {step < STEPS.length - 1 ? <Button type="button" onClick={() => setStep(step + 1)}>Next</Button> : <Submit name="intent" value="publish">Publish campaign</Submit>}
            </div>
          </div>
        </>
      )}
    </ActionForm>
  );
}
