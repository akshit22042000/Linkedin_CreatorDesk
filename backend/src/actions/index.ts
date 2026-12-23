/** Every form action, addressed as "<module>.<name>". Reached only through /rpc (see app.ts). */
import * as workspace from "./workspace";
import * as auth from "./auth";
import * as admin from "./admin";
import * as adminDisputes from "./adminDisputes";
import * as adminInsights from "./adminInsights";
import * as adminKarma from "./adminKarma";
import * as brand from "./brand";
import * as campaigns from "./campaigns";
import * as discover from "./discover";
import * as brandPayments from "./brandPayments";
import * as creator from "./creator";
import * as insights from "./insights";
import * as ledger from "./ledger";
import * as marketplace from "./marketplace";
import * as account from "./account";
import * as privacy from "./privacy";
import * as deal from "./deal";
import * as dealContent from "./dealContent";
import * as dealMoney from "./dealMoney";
import * as karma from "./karma";
import * as manager from "./manager";
import * as notifications from "./notifications";

/** Called with plain arguments instead of a form. */
export const calls = {
  "creator.generateBio": creator.generateBio,
  "marketplace.aiPitchAction": marketplace.aiPitchAction,
  "marketplace.aiMatchAction": marketplace.aiMatchAction,
  "deal.priceHelperAction": deal.priceHelperAction,
};

export const modules = { workspace, auth, admin, adminDisputes, adminInsights, adminKarma, brand, campaigns, discover, brandPayments, creator, insights, ledger, marketplace, account, privacy, deal, dealContent, dealMoney, karma, manager, notifications };

export type FormHandler = (fd: FormData) => Promise<unknown>;
export function formAction(name: string): FormHandler | null {
  if (Object.hasOwn(calls, name)) return null;
  const [mod = "", fn = ""] = name.split(".");
  if (!Object.hasOwn(modules, mod)) return null;
  const m = modules[mod as keyof typeof modules] as unknown as Record<string, unknown>;
  return Object.hasOwn(m, fn) && typeof m[fn] === "function" ? (m[fn] as FormHandler) : null;
}
