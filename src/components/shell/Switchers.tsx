"use client";
import { useRouter } from "next/navigation";
import { useTransition } from "react";

export function AutoSubmitSelect({ action, name, value, options, label }: { action: (fd: FormData) => Promise<void>; name: string; value: string; options: { value: string; label: string }[]; label: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <select aria-label={label} className="select" style={{ width: "auto", minWidth: 160 }} defaultValue={value} disabled={pending}
      onChange={(e) => { const fd = new FormData(); fd.set(name, e.target.value); start(async () => { await action(fd); router.refresh(); }); }}>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}
