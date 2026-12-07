import { type ReactNode } from "react";
type T = {
    id: number;
    text: string;
    kind: "info" | "error";
};
export declare const useToast: () => (text: string, kind?: T["kind"]) => void;
export declare function ToastProvider({ children }: {
    children: ReactNode;
}): import("react").JSX.Element;
export {};
