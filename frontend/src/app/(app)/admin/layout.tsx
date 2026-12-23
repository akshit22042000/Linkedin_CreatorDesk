import { load } from "@/api/load";
import { redirect } from "next/navigation";
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { ctx } = await load("shell");
  if (!ctx.isAdmin) redirect("/");
  return <>{children}</>;
}
