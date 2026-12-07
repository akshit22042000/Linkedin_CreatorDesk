import { type ReactNode } from "react";
/** Modal with its own trigger button (keeps server pages free of client state). */
export declare function Modal({ trigger, title, children, variant, size }: {
    trigger: ReactNode;
    title: string;
    children: ReactNode | ((close: () => void) => ReactNode);
    variant?: "primary" | "secondary" | "ghost" | "danger";
    size?: "sm" | "md";
}): import("react").JSX.Element;
export declare function Drawer({ trigger, title, children }: {
    trigger: ReactNode;
    title: string;
    children: ReactNode;
}): import("react").JSX.Element;
