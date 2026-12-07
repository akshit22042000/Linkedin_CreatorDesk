import Link from "next/link";
import { unreadCount } from "@/server/services/notifications";
import { LiveRefresh } from "./LiveRefresh";

/** Topbar right side: notification bell (with realtime refresh). Search lives on the left. */
export async function TopbarExtras({ ctx }: { ctx: { userId: string; role: string } }) {
  const n = await unreadCount(ctx.userId);
  return (
    <>
      <LiveRefresh />
      <Link href="/notifications" className="icon-btn" aria-label={`Notifications (${n} unread)`}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" /><path d="M10 20.5a2 2 0 0 0 4 0" /></svg>
        {n > 0 && <span className="notif-dot">{n > 99 ? "99+" : n}</span>}
      </Link>
    </>
  );
}
