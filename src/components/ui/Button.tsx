import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Common = { variant?: Variant; size?: "sm" | "md"; block?: boolean; children: ReactNode };
const cls = (v: Variant = "primary", s?: "sm" | "md", b?: boolean, extra?: string) =>
  ["btn", `btn-${v}`, s === "sm" && "btn-sm", b && "btn-block", extra].filter(Boolean).join(" ");

export function Button({ variant, size, block, className, ...rest }: Common & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button className={cls(variant, size, block, className)} {...rest} />;
}
export function ButtonLink({ variant, size, block, href, children, ...rest }: Common & { href: string; target?: string; download?: boolean }) {
  return <Link href={href} className={cls(variant ?? "secondary", size, block)} {...rest}>{children}</Link>;
}
