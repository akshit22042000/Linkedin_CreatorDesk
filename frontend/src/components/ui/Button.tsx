import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "inverse" | "ghost-inverse";
type Size = "sm" | "md" | "lg";
type Common = { variant?: Variant; size?: Size; block?: boolean; children: ReactNode };
const cls = (v: Variant = "primary", s?: Size, b?: boolean, extra?: string) =>
  ["btn", `btn-${v}`, s && s !== "md" && `btn-${s}`, b && "btn-block", extra].filter(Boolean).join(" ");

export function Button({ variant, size, block, className, ...rest }: Common & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button className={cls(variant, size, block, className)} {...rest} />;
}
export function ButtonLink({ variant, size, block, href, children, ...rest }: Common & { href: string; target?: string; download?: boolean }) {
  return <Link href={href} className={cls(variant ?? "secondary", size, block)} {...rest}>{children}</Link>;
}
