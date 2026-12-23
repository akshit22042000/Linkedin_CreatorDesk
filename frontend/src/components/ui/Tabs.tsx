"use client";
import { useState, type ReactNode } from "react";
import Link from "next/link";

/** Client tabs (in-page panels). */
export function Tabs({ tabs, initial }: { tabs: { key: string; label: ReactNode; content: ReactNode }[]; initial?: string }) {
  const [active, setActive] = useState(initial ?? tabs[0]?.key);
  return (
    <div>
      <div className="tabs" role="tablist">
        {tabs.map((t) => <button key={t.key} role="tab" className="tab" aria-selected={active === t.key} onClick={() => setActive(t.key)}>{t.label}</button>)}
      </div>
      {tabs.map((t) => <div key={t.key} role="tabpanel" hidden={active !== t.key}>{t.content}</div>)}
    </div>
  );
}
/** Link tabs (route-driven, server friendly). */
export function LinkTabs({ tabs, active }: { tabs: { key: string; label: ReactNode; href: string }[]; active: string }) {
  return <div className="tabs" role="tablist">{tabs.map((t) => <Link key={t.key} href={t.href} role="tab" className="tab" aria-selected={active === t.key}>{t.label}</Link>)}</div>;
}
