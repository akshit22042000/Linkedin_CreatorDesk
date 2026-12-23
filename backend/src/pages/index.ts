/** One loader per frontend page, addressed by name through /rpc/page/<name>. */
import * as admin from "./admin";
import * as brand from "./brand";
import * as creator from "./creator";
import * as dealPages from "./deal";
import * as pub from "./public";
import * as shared from "./shared";
import type { Raw } from "./page";

const { kitData: _kitData, ...publicPages } = pub;
export const pages = { ...admin, ...brand, ...creator, ...dealPages, ...publicPages, ...shared };

export type Loader = (raw: Raw) => Promise<object>;
export const pageLoader = (name: string): Loader | null => (Object.hasOwn(pages, name) ? (pages[name as keyof typeof pages] as Loader) : null);
