import { redirect } from "next/navigation";
import { requireCtx } from "@/server/auth/ctx";
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireCtx();
  if (!ctx.isAdmin) redirect("/");
  return <>{children}</>;
}
