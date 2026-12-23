// Design-bundle stand-in for next/link: Claude Design renders components outside a Next.js router,
// where the real Link throws. Renders the same <a> the real Link outputs.
import type { AnchorHTMLAttributes, ReactNode } from "react";
type Props = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & { href: string | { pathname?: string }; prefetch?: boolean; replace?: boolean; scroll?: boolean; children?: ReactNode };
export default function Link({ href, prefetch: _p, replace: _r, scroll: _s, ...rest }: Props) {
  return <a href={typeof href === "string" ? href : href.pathname ?? "#"} {...rest} />;
}
