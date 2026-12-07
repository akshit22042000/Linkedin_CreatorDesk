import { db } from "./db/client";
import { notifications, users, type NotifCategory, type NotifPrefs } from "./db/schema";
import { inArray } from "drizzle-orm";
import { publish } from "./events";
import { appUrl, sendEmail } from "./email";

type Recipient = { email: string; name: string; phone: string | null; prefs: NotifPrefs };
type Msg = { title: string; body: string; link?: string | null; category: NotifCategory };

/** Provider-agnostic outbound channels. In-app is always on; these respect each user's preferences. */
export interface Channel { name: "email" | "whatsapp"; enabled(): boolean; send(to: Recipient, n: Msg): Promise<void> }

export const EmailChannel: Channel = {
  name: "email",
  enabled: () => true, // falls back to console logging when no provider is configured
  async send(to, n) { await sendEmail(to.email, n.title, n.body, n.link ? { label: "Open in CreatorDesk", url: n.link.startsWith("http") ? n.link : appUrl() + n.link } : undefined); },
};

/**
 * WhatsApp via Meta's official WhatsApp Cloud API. Business-initiated messages need an approved template:
 * WHATSAPP_TEMPLATE (default "creatordesk_update") with two body params: {{1}} title, {{2}} link.
 * Env: WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID, optional WHATSAPP_TEMPLATE_LANG (default en).
 */
export const WhatsAppChannel: Channel = {
  name: "whatsapp",
  enabled: () => !!(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID),
  async send(to, n) {
    if (!to.phone) return;
    const r = await fetch(`https://graph.facebook.com/v21.0/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp", to: to.phone.replace(/[^\d]/g, ""), type: "template",
        template: { name: process.env.WHATSAPP_TEMPLATE ?? "creatordesk_update", language: { code: process.env.WHATSAPP_TEMPLATE_LANG ?? "en" },
          components: [{ type: "body", parameters: [{ type: "text", text: n.title.slice(0, 200) }, { type: "text", text: n.link ? (n.link.startsWith("http") ? n.link : appUrl() + n.link) : appUrl() }] }] },
      }),
    });
    if (!r.ok) throw new Error(`WhatsApp ${r.status}`);
  },
};
/** Back-compat alias (earlier name). */
export const WhatsAppStub = WhatsAppChannel;
const channels: Channel[] = [EmailChannel, WhatsAppChannel];

/** Which preference bucket a notification type falls into. */
export function categoryOf(type: string): NotifCategory {
  if (/^karma/.test(type)) return "karma";
  if (/payment|invoice|dispute/.test(type)) return "payments";
  if (/draft|content|transition|approved|live/.test(type)) return "content";
  if (/badge|manager|account|security/.test(type)) return "account";
  return "deals";
}
export function wants(prefs: NotifPrefs, cat: NotifCategory, channel: Channel["name"]) {
  const p = prefs[cat];
  return channel === "email" ? p?.email !== false : p?.whatsapp === true;
}

export type NotifyInput = { type: string; title: string; body?: string; link?: string; dedupKey?: string; email?: boolean };

export async function notify(userIds: string[], n: NotifyInput) {
  const ids = [...new Set(userIds.filter(Boolean))];
  if (!ids.length) return;
  const inserted = await db.insert(notifications)
    .values(ids.map((userId) => ({ userId, type: n.type, title: n.title, body: n.body ?? "", link: n.link ?? null, dedupKey: n.dedupKey ?? null })))
    .onConflictDoNothing()
    .returning({ userId: notifications.userId });
  const fresh = inserted.map((r) => r.userId);
  publish(fresh, { type: "notification" });
  if (n.email === false || !fresh.length) return;
  const category = categoryOf(n.type);
  const rcpts = await db.select({ email: users.email, name: users.name, phone: users.phone, prefs: users.notifPrefs, deletedAt: users.deletedAt }).from(users).where(inArray(users.id, fresh));
  await Promise.all(rcpts.filter((r) => !r.deletedAt).flatMap((r) => channels.filter((c) => c.enabled() && wants(r.prefs ?? {}, category, c.name))
    .map((c) => c.send(r, { title: n.title, body: n.body ?? "", link: n.link, category }).catch((e) => console.error(`[notify:${c.name}]`, String(e))))));
}
