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
  const workspaceLabel = ctx.isAdmin && ctx.role === "admin" ? "Admin" : ctx.role === "creator" ? "Creator workspace" : ctx.role === "manager" ? "Talent manager" : ctx.role === "agency" ? "Agency workspace" : ctx.role === "brand" ? "Brand workspace" : "Workspace";
  return (
    <div className="shell">
      <aside className="sidebar">
        <Link href="/" className="brand"><span className="logo-mark">C</span>CreatorDesk</Link>
        <div className="account-box">
          <Avatar name={ctx.user.name} src={ctx.user.avatarUrl} size={32} />
          <div className="grow"><div className="name">{ctx.user.name}</div><div className="sub">{workspaceLabel}</div></div>
        </div>
        <Nav items={items} />
        {(ctx.role === "creator" || ctx.role === "manager" || ctx.role === "brand" || ctx.role === "agency") && (
          <div className="sidebar-note"><strong>Payments are track-only</strong>{ctx.role === "creator" || ctx.role === "manager" ? "Brands pay you directly. We record invoices and payment status." : "You pay creators directly. We record invoices, UTRs and status."}</div>
        )}
      </aside>
      <div>
        <header className="topbar">
          <div className="row grow">
            <Link href="/" className="mobile-only" style={{ color: "inherit" }}><span className="logo-mark" style={{ width: 30, height: 30 }}>C</span></Link>
            <form action="/search" className="desktop-only" style={{ width: 400, maxWidth: "100%" }}><input className="input" name="q" placeholder="Search deals, brands, creators, invoices…" aria-label="Global search" /></form>
            {ctx.memberships.length > 1 && <AutoSubmitSelect label="Organisation" action={switchOrg} name="orgId" value={ctx.orgId ?? ""} options={ctx.memberships.map((m) => ({ value: m.orgId, label: m.name }))} />}
            {ctx.orgKind === "agency" && brandsList.length > 0 && <AutoSubmitSelect label="Client brand" action={switchBrand} name="brandId" value={ctx.activeBrandId ?? ""} options={brandsList.map((b) => ({ value: b.id, label: b.displayName }))} />}
            {ctx.seatRole === "viewer" && <Badge tone="warning">View only</Badge>}
          </div>
          <div className="row">
            <TopbarExtras ctx={{ userId: ctx.user.id, role: ctx.role }} />
            <span className="user-chip"><Avatar name={ctx.user.name} src={ctx.user.avatarUrl} size={32} /><span className="desktop-only">{ctx.user.name.split(" ")[0]}</span></span>
            <form action="/api/auth/logout" method="post"><button className="btn btn-ghost btn-sm">Log out</button></form>
          </div>
        </header>
        <main className="main">{children}</main>
      </div>
      <MobileNav items={items} />
    </div>
  );
}
