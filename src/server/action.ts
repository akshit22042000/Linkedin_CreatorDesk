import { unstable_rethrow } from "next/navigation";
import { ZodError } from "zod";
import type { ActionState } from "@/components/ui/ActionForm";
import { requireCtx, type Ctx } from "./auth/ctx";
import { AuthzError, UserError } from "./authz";
import { TransitionError } from "./lifecycle";

/** Wraps a server action: builds ctx, converts known errors into form state. */
export function action(fn: (ctx: Ctx, fd: FormData) => Promise<ActionState | void>) {
  return async (_prev: ActionState, fd: FormData): Promise<ActionState> => {
    try {
      const ctx = await requireCtx();
      return (await fn(ctx, fd)) ?? { ok: true };
    } catch (e) {
      unstable_rethrow(e);
      return { error: errorMessage(e) };
    }
  };
}

export function errorMessage(e: unknown): string {
  if (e instanceof ZodError) return e.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; ");
  if (e instanceof AuthzError || e instanceof UserError || e instanceof TransitionError) return e.message;
  console.error(e);
  return "Something went wrong. Please try again.";
}
