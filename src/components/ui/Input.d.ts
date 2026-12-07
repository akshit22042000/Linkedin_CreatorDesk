import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
type FieldProps = {
    label?: ReactNode;
    hint?: ReactNode;
    error?: string;
};
export declare function Field({ label, hint, error, children, htmlFor }: FieldProps & {
    children: ReactNode;
    htmlFor?: string;
}): import("react").JSX.Element;
export declare function Input({ label, hint, error, ...rest }: FieldProps & InputHTMLAttributes<HTMLInputElement>): import("react").JSX.Element;
export declare function Textarea({ label, hint, error, ...rest }: FieldProps & TextareaHTMLAttributes<HTMLTextAreaElement>): import("react").JSX.Element;
export declare function Checkbox({ label, ...rest }: {
    label: ReactNode;
} & InputHTMLAttributes<HTMLInputElement>): import("react").JSX.Element;
/** Multi-select rendered as toggle chips (checkbox group). */
export declare function ChipSelect({ name, options, selected, label }: {
    name: string;
    options: {
        value: string;
        label: string;
    }[];
    selected?: string[];
    label?: string;
}): import("react").JSX.Element;
export type { SelectHTMLAttributes };
