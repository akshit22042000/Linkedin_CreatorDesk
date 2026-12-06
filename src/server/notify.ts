import { db } from "./db/client";
import { notifications, users } from "./db/schema";
import { inArray } from "drizzle-orm";
import { publish } from "./events";

/** Provider-agnostic outbound channels. Email logs to console by default; WhatsApp is a stub. */
export interface Channel { name: string; send(to: { email: string; name: string }, n: { title: string; body: string; link?: string | null }): Promise<void> }
export const ConsoleEmail: Channel = {
  name: "email",
  async send(to, n) { if (process.env.NODE_ENV !== "test") console.info(`[email → ${to.email}] ${n.title} — ${n.body}`); },
};
export const WhatsAppStub: Channel = { name: "whatsapp", async send() { /* plug a BSP (e.g. Gupshup/Twilio) here */ } };
const channels: Channel[] = [ConsoleEmail];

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
  if (n.email !== false && fresh.length) {
    const rcpts = await db.select({ email: users.email, name: users.name }).from(users).where(inArray(users.id, fresh));
    await Promise.all(rcpts.flatMap((r) => channels.map((c) => c.send(r, { title: n.title, body: n.body ?? "", link: n.link }).catch(() => undefined))));
  }
}
