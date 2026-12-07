import { type ReactNode } from "react";
/** Client tabs (in-page panels). */
export declare function Tabs({ tabs, initial }: {
    tabs: {
        key: string;
        label: ReactNode;
        content: ReactNode;
    }[];
    initial?: string;
}): import("react").JSX.Element;
/** Link tabs (route-driven, server friendly). */
export declare function LinkTabs({ tabs, active }: {
    tabs: {
        key: string;
        label: ReactNode;
        href: string;
    }[];
    active: string;
}): import("react").JSX.Element;
