import { asc } from "drizzle-orm";
import { db } from "@/server/db/client";
import { niches, postTypes, tdsSections } from "@/server/db/schema";
import { getConfig } from "@/server/config";
import { ActionForm, Badge, Card, Input, Submit, Textarea } from "@/components/ui";
import { configAction, nicheAction, postTypeAction, tdsAction, toggleNicheAction, togglePostTypeAction } from "../actions";

export default async function Taxonomy() {
  const [n, p, t, karma, gst, misc] = await Promise.all([
    db.select().from(niches).orderBy(asc(niches.label)), db.select().from(postTypes).orderBy(asc(postTypes.sort)), db.select().from(tdsSections).orderBy(asc(tdsSections.code)),
    getConfig("karma"), getConfig("gst"), getConfig("misc"),
  ]);
  return (
    <div className="stack">
      <div className="page-head"><div><h1>Taxonomy & config</h1><p>Everything here is data, not code. Changes are audit-logged.</p></div></div>
      <div className="grid-2">
        <Card title="Niches">
          <div className="chips">{n.map((x) => <ActionForm key={x.slug} action={toggleNicheAction} className="row"><input type="hidden" name="slug" value={x.slug} /><button className={`badge ${x.active ? "badge-primary" : ""}`} title="Toggle active" style={{ border: 0, cursor: "pointer" }}>{x.label}{!x.active && " (off)"}</button></ActionForm>)}</div>
          <ActionForm action={nicheAction} reset className="row"><Input name="label" placeholder="New niche" aria-label="New niche" required /><Submit size="sm">Add</Submit></ActionForm>
        </Card>
        <Card title="Post types">
          <div className="chips">{p.map((x) => <ActionForm key={x.slug} action={togglePostTypeAction} className="row"><input type="hidden" name="slug" value={x.slug} /><button className={`badge ${x.active ? "badge-primary" : ""}`} style={{ border: 0, cursor: "pointer" }}>{x.label}{!x.active && " (off)"}</button></ActionForm>)}</div>
          <ActionForm action={postTypeAction} reset className="row"><Input name="label" placeholder="New post type" aria-label="New post type" required /><Input name="sort" type="number" placeholder="Sort" aria-label="Sort" /><Submit size="sm">Add</Submit></ActionForm>
        </Card>
        <Card title="TDS sections">
          <ul className="small">{t.map((x) => <li key={x.code}><strong>{x.code}</strong> — {x.label} · {(x.rateBps / 100).toFixed(2)}% {!x.active && <Badge>off</Badge>}</li>)}</ul>
          <ActionForm action={tdsAction} reset className="grid-3"><Input name="code" placeholder="194J-B" aria-label="Code" required /><Input name="label" placeholder="Label" aria-label="Label" required /><Input name="rate" type="number" step="0.01" placeholder="Rate %" aria-label="Rate" required /><Submit size="sm">Save section</Submit></ActionForm>
        </Card>
        {([["gst", "GST & disclosure", gst], ["misc", "Reminders, badges, benchmarks", misc]] as const).map(([k, title, v]) => (
          <Card key={k} title={title}><ActionForm action={configAction}><input type="hidden" name="key" value={k} /><Textarea name="json" defaultValue={JSON.stringify(v, null, 2)} rows={10} className="mono" aria-label={title} /><Submit size="sm">Save</Submit></ActionForm></Card>
        ))}
      </div>
      <Card title="Karma values, caps & tier thresholds"><ActionForm action={configAction}><input type="hidden" name="key" value="karma" /><Textarea name="json" defaultValue={JSON.stringify(karma, null, 2)} rows={22} aria-label="Karma config" /><Submit size="sm">Save karma config</Submit></ActionForm></Card>
    </div>
  );
}
