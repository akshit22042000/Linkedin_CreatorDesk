import type { Ctx } from "@/server/auth/ctx";
import type { LoadedDeal } from "@/server/services/deals";
import type { Taxonomy } from "@/server/services/taxonomy";
import { ContentTab } from "./ContentTab";
import { PaymentsTab } from "./PaymentsTab";

/** Extra deal tabs added by later phases. */
export const DEAL_TABS: { key: string; label: string }[] = [{ key: "content", label: "Content" }, { key: "payments", label: "Payments" }];
export function ExtraTab({ tab, l, ctx }: { tab: string; l: LoadedDeal; ctx: Ctx; tax: Taxonomy }) {
  if (tab === "content") return <ContentTab l={l} ctx={ctx} />;
  if (tab === "payments") return <PaymentsTab l={l} ctx={ctx} />;
  return null;
}
