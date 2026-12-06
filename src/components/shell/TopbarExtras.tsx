import Link from "next/link";
import { unreadCount } from "@/server/services/notifications";
import { LiveRefresh } from "./LiveRefresh";

/** Topbar: global search + notification bell (with realtime refresh). */
export async function TopbarExtras({ ctx }: { ctx: { userId: string; role: string } }) {
  const n = await unreadCount(ctx.userId);
  return (
    <>
      <LiveRefresh />
      <form action="/search" className="desktop-only"><input className="input" name="q" placeholder="Search…" aria-label="Global search" style={{ width: 200 }} /></form>
      <Link href="/notifications" className="btn btn-ghost btn-sm" aria-label={`Notifications (${n} unread)`}>🔔 {n > 0 && <span className="notif-dot">{n}</span>}</Link>
    </>
  );
}
