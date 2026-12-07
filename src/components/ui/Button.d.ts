import type { ButtonHTMLAttributes, ReactNode } from "react";
type Variant = "primary" | "secondary" | "ghost" | "danger";
type Common = {
    variant?: Variant;
    size?: "sm" | "md";
    block?: boolean;
    children: ReactNode;
};
export declare function Button({ variant, size, block, className, ...rest }: Common & ButtonHTMLAttributes<HTMLButtonElement>): import("react").JSX.Element;
export declare function ButtonLink({ variant, size, block, href, children, ...rest }: Common & {
    href: string;
    target?: string;
    download?: boolean;
}): import("react").JSX.Element;
export {};
