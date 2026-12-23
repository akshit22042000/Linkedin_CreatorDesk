"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { NavItem } from "./nav-config";

export function Nav({ items }: { items: NavItem[] }) {
  const path = usePathname();
  const active = (href: string) => path === href || (href.split("/").length > 2 && path.startsWith(href + "/"));
  return (
    <nav className="nav">
      {items.map((i) => (
        <div key={i.href} style={{ display: "contents" }}>
          {i.section && <div className="section">{i.section}</div>}
          <Link href={i.href} aria-current={active(i.href) ? "page" : undefined}>{i.label}</Link>
        </div>
      ))}
    </nav>
  );
}
export function MobileNav({ items }: { items: NavItem[] }) {
  const path = usePathname();
  return <nav className="mobile-nav">{items.filter((i) => i.mobile).slice(0, 5).map((i) => <Link key={i.href} href={i.href} aria-current={path === i.href ? "page" : undefined}>{i.label}</Link>)}</nav>;
}
