import { requireAdminCtx, requireCtx, type Ctx } from "@/server/auth/ctx";
import { isBrandSide } from "@/server/authz";
import { redirect } from "@/runtime";

/** Values from the page's URL (path params and query string), as the browser sent them. */
export type Raw = Record<string, string | string[] | undefined>;
export type Input = Record<string, string | undefined>;

const first = (raw: Raw): Input => Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
const guarded = (guard: () => Promise<Ctx>) => <T extends object>(load: (ctx: Ctx, input: Input, raw: Raw) => Promise<T>) =>
  async (raw: Raw) => {
    const ctx = await guard();
    return { ctx, ...(await load(ctx, first(raw), raw)) };
  };

/** Every page loader works out who is asking from the session cookie; the frontend never says who the user is. */
export const page = guarded(requireCtx);
export const adminPage = guarded(requireAdminCtx);
export const brandPage = guarded(async () => {
  const ctx = await requireCtx();
  if (!isBrandSide(ctx) && !ctx.isAdmin) redirect("/");
  return ctx;
});
export const publicPage = <T extends object>(load: (input: Input) => Promise<T>) => (raw: Raw) => load(first(raw));
