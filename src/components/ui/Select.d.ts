import type { ReactNode, SelectHTMLAttributes } from "react";
export declare function Select({ label, hint, options, placeholder, ...rest }: {
    label?: ReactNode;
    hint?: ReactNode;
    placeholder?: string;
    options: {
        value: string;
        label: string;
    }[];
} & SelectHTMLAttributes<HTMLSelectElement>): import("react").JSX.Element;
