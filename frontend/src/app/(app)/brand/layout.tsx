import { load } from "@/api/load";
import { isBrandSide } from "@/shared/permissions";
import { redirect } from "next/navigation";

/** Brand/agency area: other roles are sent to their own home instead of hitting a service-level "Brands only" error. */
export default async function BrandLayout({ children }: { children: React.ReactNode }) {
  const { ctx } = await load("shell");
  if (!isBrandSide(ctx) && !ctx.isAdmin) redirect("/");
  return <>{children}</>;
}
