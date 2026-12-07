import type { ReactNode } from "react";
export declare function ChatBubble({ author, when, mine, system, children }: {
    author?: ReactNode;
    when?: string;
    mine?: boolean;
    system?: boolean;
    children: ReactNode;
}): import("react").JSX.Element;
