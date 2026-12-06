import { redirect } from "next/navigation";
import { requireCtx } from "@/server/auth/ctx";
import { taxonomy } from "@/server/services/taxonomy";
import { ProfileForm } from "@/components/creator/ProfileForm";
import { Card, Stepper } from "@/components/ui";
import { saveProfileAction } from "../actions";

export default async function Onboarding() {
  const ctx = await requireCtx();
  if (ctx.role !== "creator") redirect("/");
  if (ctx.creatorId) redirect("/creator/profile");
  const tax = await taxonomy();
  return (
    <div className="stack">
      <div className="page-head"><div><h1>Set up your creator profile</h1><p>Brands see this on your media kit. You can change everything later.</p></div></div>
      <Stepper steps={["Profile", "Rate card", "Media kit"]} current={0} />
      <Card><ProfileForm action={saveProfileAction} tax={tax} onboarding /></Card>
    </div>
  );
}
