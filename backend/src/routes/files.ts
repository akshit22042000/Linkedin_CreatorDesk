/** File downloads and exports. */
import { eq } from "drizzle-orm";
import { text, web } from "@/http";
import { errorMessage } from "@/server/action";
import { getCtx } from "@/server/auth/ctx";
import { db } from "@/server/db/client";
import { files } from "@/server/db/schema";
import { appUrl } from "@/server/email";
import { canReadFile } from "@/server/file-access";
import { Doc, rs } from "@/server/pdf";
import { mediaKit } from "@/server/services/creators";
import { invoicePdf, ledgerCsv } from "@/server/services/money";
import { exportMyData } from "@/server/services/platform";
import { taxonomy } from "@/server/services/taxonomy";
import { storage } from "@/server/storage";
import { compact, formatDate } from "@/shared/format";
import { labelOf, TRUST_LABEL } from "@/shared/labels";

/** Uploads. Public files (media-kit assets) are open; private ones go through canReadFile. */
export const file = web(async (c) => {
  const id = c.req.param("id") ?? "";
  const f = await db.query.files.findFirst({ where: eq(files.id, id) });
  if (!f) return text("Not found", 404);
  if (!f.isPublic) {
    const ctx = await getCtx();
    if (!ctx) return text("Unauthorized", 401);
    if (!(await canReadFile(ctx, f))) return text("Not found", 404);
  }
  const bytes = await storage.get(f.key);
  if (!bytes) return text("Not found", 404);
  return new Response(Buffer.from(bytes), { headers: { "content-type": f.mime, "content-disposition": `inline; filename="${f.name.replace(/"/g, "")}"`, "cache-control": "private, max-age=3600", "x-content-type-options": "nosniff" } });
});

export const invoice = web(async (c) => {
  const ctx = await getCtx();
  if (!ctx) return text("Unauthorized", 401);
  try {
    const { bytes, name } = await invoicePdf(ctx, c.req.param("id") ?? "");
    return new Response(Buffer.from(bytes), { headers: { "content-type": "application/pdf", "content-disposition": `inline; filename="${name}"`, "cache-control": "private, no-store" } });
  } catch (e) { return text(errorMessage(e), 404); }
});

/** CSV export of the creator ledger (invoices + off-platform deals). */
export const ledger = web(async (c) => {
  const ctx = await getCtx();
  if (!ctx) return text("Unauthorized", 401);
  const creatorId = c.req.query("creator") ?? ctx.creatorId;
  if (!creatorId) return text("No creator profile", 400);
  try {
    const csv = await ledgerCsv(ctx, creatorId);
    return new Response(csv, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="creatordesk-ledger-${new Date().toISOString().slice(0, 10)}.csv"` } });
  } catch (e) { return text(errorMessage(e), 403); }
});

/** DPDP data-portability export for the signed-in user. */
export const myData = web(async () => {
  const ctx = await getCtx();
  if (!ctx) return text("Unauthorized", 401);
  const data = await exportMyData(ctx);
  return new Response(JSON.stringify(data, null, 2), { headers: { "content-type": "application/json", "content-disposition": `attachment; filename="creatordesk-my-data-${new Date().toISOString().slice(0, 10)}.json"`, "cache-control": "no-store" } });
});

export const kitPdf = web(async (c) => {
  const kit = await mediaKit(c.req.param("slug") ?? "");
  if (!kit) return text("Not found", 404);
  const tax = await taxonomy();
  const { creator, insight, visible } = kit;
  const d = await Doc.create();
  d.title(creator.name, `${creator.headline}${creator.city ? " - " + creator.city : ""}`);
  d.kv([["LinkedIn", creator.linkedinUrl], ["Niches", creator.niches.map((n) => labelOf(tax.niches, n)).join(", ")], ["Languages", creator.languages.join(", ")]]);
  if (visible("bio") && creator.bio) { d.h("About"); d.text(creator.bio); if (creator.positioning) d.text(creator.positioning, { bold: true }); }
  if (visible("stats")) {
    const t = insight ? ` (${TRUST_LABEL[insight.trustLevel]}, ${formatDate(insight.capturedAt)})` : "";
    d.h("Key stats" + t);
    d.kv([["Followers", compact(insight?.followers ?? creator.followers)], ["Avg impressions / post", compact(insight?.avgImpressions)], ["Avg engagement rate", insight?.engagementRate != null ? `${insight.engagementRate.toFixed(1)}%` : "-"], ["Posts / week", String(insight?.postsPerWeek ?? "-")]]);
  }
  if (visible("audience") && insight) {
    for (const [k, label] of [["seniority", "Seniority"], ["industry", "Industry"], ["geography", "Geography"]] as const) {
      const v = insight.demographics[k];
      if (v && Object.keys(v).length) d.kv([[label, Object.entries(v).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([a, b]) => `${a} ${b}%`).join(", ")]]);
    }
  }
  if (visible("collabs") && kit.collabs.length) { d.h("Top collab posts"); d.table(["Post", "Brand", "Impressions", "Engagements"], kit.collabs.slice(0, 6).map((p) => [p.title, p.brandName ?? "", compact(p.impressions), compact(p.engagements)]), [4, 2, 1.3, 1.3], [2, 3]); }
  if (visible("organic") && kit.organic.length) { d.h("Top organic posts"); d.table(["Post", "Impressions", "Engagements"], kit.organic.slice(0, 6).map((p) => [p.title, compact(p.impressions), compact(p.engagements)]), [5, 1.3, 1.3], [1, 2]); }
  if (visible("brands") && kit.brandWall.length) { d.h("Brands worked with"); d.text(kit.brandWall.map((b) => b.name).join("  -  ")); }
  if (visible("testimonials") && kit.testimonials.length) { d.h("Testimonials"); kit.testimonials.slice(0, 4).forEach((t) => d.text(`"${t.comment}" - ${t.brand}`)); }
  if (visible("rates") && kit.rateCard.rates.length) { d.h("Rate card"); d.table(["Post type", "Price"], kit.rateCard.rates.map((r) => [labelOf(tax.postTypes, r.postType), (r.pricing === "starting_at" ? "from " : "") + rs(r.price)]), [4, 2], [1]); }
  d.footer(`CreatorDesk media kit - ${appUrl()}/kit/${creator.slug} - generated ${formatDate(new Date())}`);
  const bytes = await d.save();
  return new Response(Buffer.from(bytes), { headers: { "content-type": "application/pdf", "content-disposition": `inline; filename="${creator.slug}-media-kit.pdf"` } });
});
