import type { ReactNode } from "react";
export type Column<T> = {
    key: string;
    header: ReactNode;
    render: (row: T) => ReactNode;
    align?: "right";
};
export declare function Table<T>({ columns, rows, rowKey, empty }: {
    columns: Column<T>[];
    rows: T[];
    rowKey: (r: T) => string;
    empty?: ReactNode;
}): import("react").JSX.Element;
