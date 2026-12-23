import { load } from "@/api/load";
import { notFound } from "next/navigation";
import { PublicMediaKit } from "@/components/creator/MediaKitView";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { kit } = await load("kit", { slug: (await params).slug });
  return { title: kit ? `${kit.creator.name} — Media kit · CreatorDesk` : "Media kit" };
}

export default async function PublicKit({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { kit, tax, owner } = await load("kit", { slug });
  if (!kit) notFound();
  return (
    <main>
      {owner && <div className="alert" style={{ borderRadius: 0, textAlign: "center" }}>You&apos;re viewing your own kit. Hidden sections are shown to you only.</div>}
      <PublicMediaKit kit={kit} tax={tax} owner={owner} slug={slug} />
    </main>
  );
}
