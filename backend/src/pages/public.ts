import { redirect } from "@/runtime";
import { errorMessage } from "@/server/action";
import { getCtx } from "@/server/auth/ctx";
import { googleEnabled } from "@/server/auth/google";
import { linkedinEnabled } from "@/server/auth/linkedin";
import { demoLoginEnabled } from "@/server/auth/demo";
import { homeFor } from "@/server/services/auth";
import { mediaKit, type MediaKit } from "@/server/services/creators";
import { sharedReport } from "@/server/services/platform";
import { peekToken, verifyEmail as confirmEmail } from "@/server/services/security";
import { taxonomy } from "@/server/services/taxonomy";
import { MEDIA_KIT_SECTIONS } from "@/shared/labels";
import { publicPage } from "./page";

export type KitSection = (typeof MEDIA_KIT_SECTIONS)[number];
/** The kit as plain data: `visible` becomes a map of section → shown publicly. */
export const kitData = (kit: MediaKit) => ({ ...kit, visible: Object.fromEntries(MEDIA_KIT_SECTIONS.map((s) => [s, kit.visible(s)])) as Record<KitSection, boolean> });

export const landing = publicPage(async () => {
  const ctx = await getCtx();
  if (ctx) redirect(homeFor(ctx.user));
  return {};
});
export const signIn = publicPage(async () => ({ google: googleEnabled(), linkedin: linkedinEnabled(), demo: demoLoginEnabled() }));
export const resetPassword = publicPage(async ({ token }) => ({ valid: token ? !!(await peekToken(token, "reset_password")) : false }));
export const verifyEmail = publicPage(async ({ token = "" }) => {
  try { await confirmEmail(token); return { error: null as string | null }; } catch (e) { return { error: errorMessage(e) as string | null }; }
});
export const share = publicPage(async ({ token = "" }) => ({ report: (await sharedReport(token)) ?? null }));
export const kit = publicPage(async ({ slug = "" }) => {
  const [k, tax, ctx] = await Promise.all([mediaKit(slug), taxonomy(), getCtx()]);
  return { kit: k ? kitData(k) : null, tax, owner: !!k && !!ctx && ctx.creatorIds.includes(k.creator.id) };
});
