import type { ReactNode } from "react";
export declare function Timeline({ items }: {
    items: {
        id: string;
        title: ReactNode;
        when: string;
        body?: ReactNode;
    }[];
}): import("react").JSX.Element;
