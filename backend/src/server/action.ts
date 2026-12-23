import { rethrowSignal } from "@/runtime";
import { ZodError } from "zod";
import { requireCtx, type Ctx } from "./auth/ctx";
import { AuthzError, UserError } from "./authz";
import { TransitionError } from "@/shared/lifecycle";

/** What a form gets back after submitting. */
export type ActionState = { ok?: boolean; error?: string; message?: string; redirect?: string; data?: unknown } | null;

/** Wraps a form action: builds ctx from the session, converts known errors into form state. */
export function action(fn: (ctx: Ctx, fd: FormData) => Promise<ActionState | void>) {
  return async (fd: FormData): Promise<ActionState> => {
    try {
      const ctx = await requireCtx();
      return (await fn(ctx, fd)) ?? { ok: true };
    } catch (e) {
      rethrowSignal(e);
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
