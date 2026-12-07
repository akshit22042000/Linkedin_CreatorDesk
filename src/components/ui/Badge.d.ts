import type { ReactNode } from "react";
export type Tone = "neutral" | "primary" | "success" | "warning" | "danger" | "info" | "accent" | "bronze" | "silver" | "gold" | "platinum";
export declare function Badge({ tone, children, title }: {
    tone?: Tone;
    children: ReactNode;
    title?: string;
}): import("react").JSX.Element;
