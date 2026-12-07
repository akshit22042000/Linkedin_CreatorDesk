import { notFound } from "next/navigation";
import { mediaKit } from "@/server/services/creators";
import { taxonomy } from "@/server/services/taxonomy";
import { getCtx } from "@/server/auth/ctx";
import { PublicMediaKit } from "@/components/creator/MediaKitView";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const kit = await mediaKit((await params).slug);
  return { title: kit ? `${kit.creator.name} — Media kit · CreatorDesk` : "Media kit" };
}

export default async function PublicKit({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [kit, tax, ctx] = await Promise.all([mediaKit(slug), taxonomy(), getCtx()]);
  if (!kit) notFound();
  const owner = !!ctx && ctx.creatorIds.includes(kit.creator.id);
  return (
    <main>
      {owner && <div className="alert" style={{ borderRadius: 0, textAlign: "center" }}>You&apos;re viewing your own kit. Hidden sections are shown to you only.</div>}
      <PublicMediaKit kit={kit} tax={tax} owner={owner} slug={slug} />
    </main>
  );
}
