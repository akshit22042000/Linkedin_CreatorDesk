import type { Ctx } from "@/server/auth/ctx";
import type { LoadedDeal } from "@/server/services/deals";
import type { Taxonomy } from "@/server/services/taxonomy";

/** Extra deal tabs added by later phases (content, payments). */
export const DEAL_TABS: { key: string; label: string }[] = [];
export function ExtraTab(_: { tab: string; l: LoadedDeal; ctx: Ctx; tax: Taxonomy }) { return null; }
