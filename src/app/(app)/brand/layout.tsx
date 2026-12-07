import { redirect } from "next/navigation";
import { requireCtx } from "@/server/auth/ctx";
import { isBrandSide } from "@/server/authz";

/** Brand/agency area: other roles are sent to their own home instead of hitting a service-level "Brands only" error. */
export default async function BrandLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireCtx();
  if (!isBrandSide(ctx) && !ctx.isAdmin) redirect("/");
  return <>{children}</>;
}
