import Link from "next/link";
import { notFound } from "next/navigation";
import { mediaKit } from "@/server/services/creators";
import { taxonomy } from "@/server/services/taxonomy";
import { getCtx } from "@/server/auth/ctx";
import { MediaKitView } from "@/components/creator/MediaKitView";
import { ButtonLink } from "@/components/ui";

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
    <main className="public-wrap stack">
      <div className="row-between"><Link href="/" className="bold">CreatorDesk</Link><div className="row"><ButtonLink href={`/kit/${slug}/pdf`} size="sm">Download PDF</ButtonLink>{owner && <ButtonLink href="/creator/profile?tab=kit" size="sm">Edit</ButtonLink>}</div></div>
      {owner && <div className="alert">You&apos;re viewing your own kit — hidden sections are shown to you only.</div>}
      <MediaKitView kit={kit} tax={tax} owner={owner} />
    </main>
  );
}
