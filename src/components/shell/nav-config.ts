import type { Ctx } from "@/server/auth/ctx";

export type NavItem = { href: string; label: string; section?: string; mobile?: boolean };

export function navFor(ctx: Ctx): NavItem[] {
  const items: NavItem[] = [];
  if (ctx.role === "creator") items.push(
    { href: "/creator", label: "Home", mobile: true },
    { href: "/creator/marketplace", label: "Marketplace", mobile: true },
    { href: "/creator/campaigns", label: "My campaigns", mobile: true },
    { href: "/creator/profile", label: "Profile & media kit", mobile: true },
    { href: "/karma", label: "Karma", mobile: true },
    { href: "/creator/insights", label: "Insights" },
    { href: "/creator/ledger", label: "Ledger" },
    { href: "/creator/calendar", label: "Calendar" },
    { href: "/notifications", label: "Notifications" },
    { href: "/creator/settings", label: "Settings", section: "Account" },
  );
  if (ctx.role === "manager") items.push(
    { href: "/manager", label: "Roster", mobile: true },
    { href: "/creator/marketplace", label: "Marketplace", mobile: true },
    { href: "/creator/campaigns", label: "Roster campaigns", mobile: true },
    { href: "/creator/ledger", label: "Ledger" },
    { href: "/creator/calendar", label: "Calendar" },
    { href: "/notifications", label: "Notifications" },
    { href: "/creator/settings", label: "Settings", section: "Account" },
  );
  if (ctx.role === "brand" || ctx.role === "agency") items.push(
    { href: "/brand", label: "Dashboard", mobile: true },
    { href: "/brand/campaigns", label: "Campaigns", mobile: true },
    { href: "/brand/discover", label: "Discover creators", mobile: true },
    { href: "/brand/lists", label: "Lists" },
    { href: "/brand/payments", label: "Payments" },
    { href: "/brand/calendar", label: "Calendar" },
    { href: "/notifications", label: "Notifications" },
    { href: "/brand/profile", label: "Brand & guidelines", section: "Brand" },
    { href: "/brand/team", label: "Team seats" },
    ...(ctx.orgKind === "agency" ? [{ href: "/brand/clients", label: "Client brands" }] : []),
    { href: "/creator/settings", label: "Settings", section: "Account" },
  );
  if (ctx.isAdmin) items.push(
    { href: "/admin", label: "Admin overview", section: "Admin", mobile: ctx.role === "admin" },
    { href: "/admin/verification", label: "Verification" },
    { href: "/admin/users", label: "Users" },
    { href: "/admin/karma", label: "Karma integrity" },
    { href: "/admin/insights", label: "Insight badges" },
    { href: "/admin/disputes", label: "Disputes" },
    { href: "/admin/taxonomy", label: "Taxonomy & config" },
    { href: "/admin/audit", label: "Audit log" },
  );
  return items;
}
