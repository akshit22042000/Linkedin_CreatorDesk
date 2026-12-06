import Link from "next/link";
import { requireCtx } from "@/server/auth/ctx";
import { navFor } from "@/components/shell/nav-config";
import { MobileNav, Nav } from "@/components/shell/Nav";
import { AutoSubmitSelect } from "@/components/shell/Switchers";
import { Avatar, Badge } from "@/components/ui";
import { orgBrands } from "@/server/services/brands";
import { switchBrand, switchOrg } from "./switch-actions";
import { TopbarExtras } from "@/components/shell/TopbarExtras";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireCtx();
  const items = navFor(ctx);
  const brandsList = ctx.orgKind === "agency" ? await orgBrands(ctx) : [];
  return (
    <div className="shell">
      <aside className="sidebar"><Link href="/" className="brand">CreatorDesk</Link><Nav items={items} /></aside>
      <div>
        <header className="topbar">
          <div className="row">
            <strong className="mobile-only">CreatorDesk</strong>
            {ctx.memberships.length > 1 && <AutoSubmitSelect label="Organisation" action={switchOrg} name="orgId" value={ctx.orgId ?? ""} options={ctx.memberships.map((m) => ({ value: m.orgId, label: m.name }))} />}
            {ctx.orgKind === "agency" && brandsList.length > 0 && <AutoSubmitSelect label="Client brand" action={switchBrand} name="brandId" value={ctx.activeBrandId ?? ""} options={brandsList.map((b) => ({ value: b.id, label: b.displayName }))} />}
            {ctx.seatRole === "viewer" && <Badge tone="warning">View only</Badge>}
          </div>
          <div className="row">
            <TopbarExtras ctx={{ userId: ctx.user.id, role: ctx.role }} />
            <Avatar name={ctx.user.name} src={ctx.user.avatarUrl} size={30} />
            <span className="small">{ctx.user.name}</span>
            <form action="/api/auth/logout" method="post"><button className="btn btn-ghost btn-sm">Log out</button></form>
          </div>
        </header>
        <main className="main">{children}</main>
      </div>
      <MobileNav items={items} />
    </div>
  );
}
