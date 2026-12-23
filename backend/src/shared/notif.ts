export type NotifCategory = "deals" | "content" | "payments" | "karma" | "account";
export type NotifPrefs = Partial<Record<NotifCategory, { email?: boolean; whatsapp?: boolean }>>;

export const NOTIF_CATEGORIES: { key: NotifCategory; label: string; hint: string }[] = [
  { key: "deals", label: "Deals & offers", hint: "Invites, applications, offers, counters, messages" },
  { key: "content", label: "Content", hint: "Draft feedback, approvals, go-live checks" },
  { key: "payments", label: "Payments", hint: "Invoices, due and overdue reminders, payment marks" },
  { key: "karma", label: "Karma", hint: "Proof confirmations, flags and strikes" },
  { key: "account", label: "Account", hint: "Verification badges, manager links" },
];

/** Email is on unless switched off; WhatsApp is opt-in. */
export function wants(prefs: NotifPrefs, cat: NotifCategory, channel: "email" | "whatsapp") {
  const p = prefs[cat];
  return channel === "email" ? p?.email !== false : p?.whatsapp === true;
}
