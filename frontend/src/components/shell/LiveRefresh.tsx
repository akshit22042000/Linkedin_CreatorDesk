"use client";
import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui";

/** Subscribes to /api/events and refreshes server components when something changes (debounced). */
export function LiveRefresh() {
  const router = useRouter();
  const toast = useToast();
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    let es: EventSource, retry: ReturnType<typeof setTimeout> | undefined;
    const connect = () => {
      es = new EventSource("/api/events");
      es.onmessage = (m) => {
        try {
          const e = JSON.parse(m.data) as { type: string };
          if (e.type === "notification") toast("New notification");
        } catch { /* ignore */ }
        if (t.current) clearTimeout(t.current);
        t.current = setTimeout(() => router.refresh(), 400);
      };
      // Browsers reconnect dropped streams themselves, but give up on an error reply (backend asleep or redeploying).
      es.onerror = () => { if (es.readyState === EventSource.CLOSED) retry = setTimeout(connect, 30_000); };
    };
    connect();
    return () => { es.close(); clearTimeout(retry); if (t.current) clearTimeout(t.current); };
  }, [router, toast]);
  return null;
}
