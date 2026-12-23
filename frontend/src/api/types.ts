/** Names for the backend data that components take as props. */
import type { Pages } from "./contract";

export type { Pages };
export type Ctx = Pages["shell"]["ctx"];
export type Taxonomy = Pages["deal"]["tax"];
export type LoadedDeal = Pages["deal"]["deal"];
export type DealTab<K extends "negotiation" | "content" | "payments" | "messages" | "timeline"> = NonNullable<Pages["deal"][K]>;
export type Creator = Pages["creatorProfile"]["creator"];
export type Brand = NonNullable<Pages["brandProfile"]["profile"]>["brand"];
export type Brief = Pages["brandCampaign"]["campaign"]["brief"];
export type MediaKit = NonNullable<Pages["kit"]["kit"]>;
export type DiscoverRow = Pages["brandDiscover"]["rows"][number];
