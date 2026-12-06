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
    const es = new EventSource("/api/events");
    es.onmessage = (m) => {
      try {
        const e = JSON.parse(m.data) as { type: string };
        if (e.type === "notification") toast("New notification");
      } catch { /* ignore */ }
      if (t.current) clearTimeout(t.current);
      t.current = setTimeout(() => router.refresh(), 400);
    };
    return () => { es.close(); if (t.current) clearTimeout(t.current); };
  }, [router, toast]);
  return null;
}
