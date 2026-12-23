"use client";
import { useMemo, useState } from "react";
import { ActionForm, Button, Field, FileDrop, Input, Select, Submit, Textarea } from "@/components/ui";
import type { ActionState } from "@/components/ui/ActionForm";
import { computeInvoiceTax } from "@/shared/tax";
import { formatINR } from "@/shared/format";

type Item = { description: string; qty: number; rateRupees: number };
export function InvoiceForm({ dealId, action, prefill, states, tds, gstRegistered, gstRateBps, creatorState, source }: {
  dealId: string; action: (p: ActionState, fd: FormData) => Promise<ActionState>;
  prefill: { placeOfSupply: string; dueInDays: number; tdsSection: string; lineItems: { description: string; qty: number; rate: number }[]; notes: string };
  states: { value: string; label: string }[]; tds: { code: string; label: string; rateBps: number }[]; gstRegistered: boolean; gstRateBps: number; creatorState: string; source: string;
}) {
  const [items, setItems] = useState<Item[]>(prefill.lineItems.map((l) => ({ description: l.description, qty: l.qty, rateRupees: l.rate / 100 })));
  const [pos, setPos] = useState(prefill.placeOfSupply);
  const [tdsCode, setTds] = useState(prefill.tdsSection);
  const tax = useMemo(() => computeInvoiceTax({ lineItems: items.map((i) => ({ qty: Number(i.qty) || 0, rate: Math.round((Number(i.rateRupees) || 0) * 100) })), gstRegistered, gstRateBps, creatorState, placeOfSupply: pos, tdsRateBps: tds.find((t) => t.code === tdsCode)?.rateBps ?? 0 }), [items, gstRegistered, gstRateBps, creatorState, pos, tdsCode, tds]);
  const set = (i: number, patch: Partial<Item>) => setItems((xs) => xs.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  return (
    <ActionForm action={action}>
      <input type="hidden" name="dealId" value={dealId} /><input type="hidden" name="items" value={JSON.stringify(items)} />
      <p className="xs muted">Prefilled from the agreed offer and brand billing details ({source === "ai" ? "AI" : "rules"}). Check everything before sending.</p>
      <div className="stack-sm">
        {items.map((it, i) => (
          <div key={i} className="row" style={{ alignItems: "flex-end" }}>
            <div className="grow"><Input label={i === 0 ? "Description" : undefined} aria-label="Description" value={it.description} onChange={(e) => set(i, { description: e.target.value })} /></div>
            <div style={{ width: 80 }}><Input label={i === 0 ? "Qty" : undefined} aria-label="Quantity" type="number" min={1} value={it.qty} onChange={(e) => set(i, { qty: Number(e.target.value) })} /></div>
            <div style={{ width: 140 }}><Input label={i === 0 ? "Rate (₹)" : undefined} aria-label="Rate in rupees" type="number" min={0} step="0.01" value={it.rateRupees} onChange={(e) => set(i, { rateRupees: Number(e.target.value) })} /></div>
            <Button type="button" size="sm" variant="ghost" aria-label="Remove line" onClick={() => setItems((xs) => xs.filter((_, j) => j !== i))} disabled={items.length === 1}>✕</Button>
          </div>
        ))}
        <div><Button type="button" size="sm" variant="secondary" onClick={() => setItems((xs) => [...xs, { description: "", qty: 1, rateRupees: 0 }])}>+ Add line</Button></div>
      </div>
      <div className="grid-3">
        <Select label="Place of supply (brand's state)" name="placeOfSupply" value={pos} onChange={(e) => setPos(e.target.value)} options={states} />
        <Input label="Due in (days)" name="dueInDays" type="number" min={0} max={180} defaultValue={prefill.dueInDays} />
        <Select label="TDS deduction (optional)" hint="Leave as No TDS unless the brand has told you it will deduct TDS." name="tdsSection" value={tdsCode} onChange={(e) => setTds(e.target.value)} placeholder="No TDS (default)" options={tds.filter((t) => t.code !== "NONE" && t.rateBps > 0).map((t) => ({ value: t.code, label: `${t.code} · ${t.label} (${t.rateBps / 100}%)` }))} />
      </div>
      <div className="card card-flat small">
        <div className="row-between"><span>Taxable value</span><strong>{formatINR(tax.subtotal)}</strong></div>
        {tax.mode === "intra" && <><div className="row-between"><span>CGST {gstRateBps / 200}%</span><span>{formatINR(tax.cgst)}</span></div><div className="row-between"><span>SGST {gstRateBps / 200}%</span><span>{formatINR(tax.sgst)}</span></div></>}
        {tax.mode === "inter" && <div className="row-between"><span>IGST {gstRateBps / 100}%</span><span>{formatINR(tax.igst)}</span></div>}
        {tax.mode === "none" && <div className="row-between muted"><span>GST</span><span>{gstRegistered ? "0%" : "Not registered — no GST charged"}</span></div>}
        <div className="row-between"><span>Invoice total</span><strong>{formatINR(tax.total)}</strong></div>
        {tax.tdsAmount > 0 && <div className="row-between"><span>Less TDS (on value before GST)</span><span>− {formatINR(tax.tdsAmount)}</span></div>}
        <div className="row-between"><span>You receive</span><strong>{formatINR(tax.netReceivable)}</strong></div>
        <p className="xs muted" style={{ marginTop: 8 }}>Tax is computed from configured rates. Please verify with your CA.</p>
      </div>
      <Textarea label="Notes (optional)" name="notes" rows={2} defaultValue={prefill.notes} />
      <Field label="Already have your own invoice PDF? Upload it instead (we still track the numbers above)"><FileDrop name="pdf" accept="application/pdf" /></Field>
      <div><Submit>Create &amp; send invoice</Submit></div>
    </ActionForm>
  );
}
