import { NextResponse } from "next/server";
import { mediaKit } from "@/server/services/creators";
import { taxonomy, labelOf } from "@/server/services/taxonomy";
import { Doc, rs } from "@/server/pdf";
import { compact, formatDate } from "@/lib/format";
import { TRUST_LABEL } from "@/server/services/creators";

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const kit = await mediaKit((await params).slug);
  if (!kit) return new NextResponse("Not found", { status: 404 });
  const tax = await taxonomy();
  const { creator: c, insight, visible } = kit;
  const d = await Doc.create();
  d.title(c.name, `${c.headline}${c.city ? " - " + c.city : ""}`);
  d.kv([["LinkedIn", c.linkedinUrl], ["Niches", c.niches.map((n) => labelOf(tax.niches, n)).join(", ")], ["Languages", c.languages.join(", ")]]);
  if (visible("bio") && c.bio) { d.h("About"); d.text(c.bio); if (c.positioning) d.text(c.positioning, { bold: true }); }
  if (visible("stats")) {
    const t = insight ? ` (${TRUST_LABEL[insight.trustLevel]}, ${formatDate(insight.capturedAt)})` : "";
    d.h("Key stats" + t);
    d.kv([["Followers", compact(insight?.followers ?? c.followers)], ["Avg impressions / post", compact(insight?.avgImpressions)], ["Avg engagement rate", insight?.engagementRate != null ? `${insight.engagementRate.toFixed(1)}%` : "-"], ["Posts / week", String(insight?.postsPerWeek ?? "-")]]);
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
  d.footer(`CreatorDesk media kit - ${process.env.APP_URL ?? ""}/kit/${c.slug} - generated ${formatDate(new Date())}`);
  const bytes = await d.save();
  return new NextResponse(Buffer.from(bytes), { headers: { "content-type": "application/pdf", "content-disposition": `inline; filename="${c.slug}-media-kit.pdf"` } });
}
