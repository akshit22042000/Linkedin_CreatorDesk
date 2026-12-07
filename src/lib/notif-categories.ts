import type { NotifCategory } from "@/server/db/schema";

export const NOTIF_CATEGORIES: { key: NotifCategory; label: string; hint: string }[] = [
  { key: "deals", label: "Deals & offers", hint: "Invites, applications, offers, counters, messages" },
  { key: "content", label: "Content", hint: "Draft feedback, approvals, go-live checks" },
  { key: "payments", label: "Payments", hint: "Invoices, due and overdue reminders, payment marks" },
  { key: "karma", label: "Karma", hint: "Proof confirmations, flags and strikes" },
  { key: "account", label: "Account", hint: "Verification badges, manager links" },
];
