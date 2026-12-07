import type { Ctx } from "@/server/auth/ctx";

export type NavItem = { href: string; label: string; section?: string; mobile?: boolean };

export function navFor(ctx: Ctx): NavItem[] {
  const items: NavItem[] = [];
  if (ctx.role === "creator") items.push(
    { href: "/creator", label: "Home", section: "Work", mobile: true },
    { href: "/creator/marketplace", label: "Marketplace", mobile: true },
    { href: "/creator/campaigns", label: "Deals", mobile: true },
    { href: "/creator/calendar", label: "Calendar" },
    { href: "/creator/profile", label: "Media kit", section: "Profile" },
    { href: "/creator/insights", label: "Insights" },
    { href: "/creator/ledger", label: "Ledger", section: "Money", mobile: true },
    { href: "/creator/settings", label: "Tax & settings" },
    { href: "/karma", label: "Karma", section: "Community", mobile: true },
    { href: "/notifications", label: "Notifications" },
  );
  if (ctx.role === "manager") items.push(
    { href: "/manager", label: "Roster", section: "Work", mobile: true },
    { href: "/creator/marketplace", label: "Marketplace", mobile: true },
    { href: "/creator/campaigns", label: "Roster campaigns", mobile: true },
    { href: "/creator/calendar", label: "Calendar" },
    { href: "/creator/ledger", label: "Ledger", section: "Money", mobile: true },
    { href: "/notifications", label: "Notifications", section: "Account" },
    { href: "/creator/settings", label: "Settings" },
  );
  if (ctx.role === "brand" || ctx.role === "agency") items.push(
    { href: "/brand", label: "Dashboard", section: "Work", mobile: true },
    { href: "/brand/campaigns", label: "Campaigns", mobile: true },
    { href: "/brand/calendar", label: "Calendar" },
    { href: "/brand/discover", label: "Discover creators", section: "Creators", mobile: true },
    { href: "/brand/lists", label: "Lists" },
    { href: "/brand/payments", label: "Payables", section: "Money", mobile: true },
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
