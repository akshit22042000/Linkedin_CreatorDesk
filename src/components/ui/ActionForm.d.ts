import { type ReactNode } from "react";
export type ActionState = {
    ok?: boolean;
    error?: string;
    message?: string;
    redirect?: string;
    data?: unknown;
} | null;
type Action = (prev: ActionState, fd: FormData) => Promise<ActionState>;
/** Form bound to a server action: shows errors, toasts success, optional reset + redirect. */
export declare function ActionForm({ action, children, reset, className, onDone, confirm }: {
    action: Action;
    children: ReactNode | ((s: ActionState) => ReactNode);
    reset?: boolean;
    className?: string;
    onDone?: (s: ActionState) => void;
    confirm?: string;
}): import("react").JSX.Element;
export declare function Submit({ children, variant, size, block, name, value }: {
    children: ReactNode;
    variant?: "primary" | "secondary" | "ghost" | "danger";
    size?: "sm" | "md";
    block?: boolean;
    name?: string;
    value?: string;
}): import("react").JSX.Element;
export {};
