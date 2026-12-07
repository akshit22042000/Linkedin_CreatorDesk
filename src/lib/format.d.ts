/** Money is stored as integer paise. */
export declare const rupees: (r: number) => number;
export declare const toRupees: (paise: number) => number;
export declare function formatINR(paise: number | null | undefined, opts?: {
    decimals?: boolean;
}): string;
export declare function compact(n: number | null | undefined): string;
export declare function formatDate(d: Date | string | null | undefined, withTime?: boolean): string;
export declare const pct: (v: number | null | undefined, d?: number) => string;
export declare function slugify(s: string): string;
export declare const daysBetween: (a: Date, b: Date) => number;
export declare const addDays: (d: Date, n: number) => Date;
export declare function followerBand(f: number): string;
export declare function initials(name: string): string;
