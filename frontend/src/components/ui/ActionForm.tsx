"use client";
import { useActionState, useEffect, useRef, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import { sendFiles } from "@/api/send-files";
import { useToast } from "./Toast";
import { Button } from "./Button";

export type ActionState = { ok?: boolean; error?: string; message?: string; redirect?: string; data?: unknown } | null;
type Action = (prev: ActionState, fd: FormData) => Promise<ActionState>;

/** Form bound to a server action: uploads files, shows errors, toasts success, optional reset + redirect. */
export function ActionForm({ action, children, reset, className, onDone, confirm }: { action: Action; children: ReactNode | ((s: ActionState) => ReactNode); reset?: boolean; className?: string; onDone?: (s: ActionState) => void; confirm?: string }) {
  const [state, formAction] = useActionState(async (prev: ActionState, fd: FormData): Promise<ActionState> => {
    const sent = await sendFiles(fd);
    return "error" in sent ? sent : action(prev, sent.fd);
  }, null);
  const toast = useToast();
  const router = useRouter();
  const ref = useRef<HTMLFormElement>(null);
  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; });
  useEffect(() => {
    if (!state) return;
    if (state.error) toast(state.error, "error");
    else {
      if (state.message) toast(state.message);
      if (reset) ref.current?.reset();
      done.current?.(state);
      if (state.redirect) router.push(state.redirect);
      else router.refresh();
    }
  }, [state, toast, reset, router]);
  return (
    <form ref={ref} action={formAction} className={className ?? "stack"} onSubmit={(e) => { if (confirm && !window.confirm(confirm)) e.preventDefault(); }}>
      {typeof children === "function" ? children(state) : children}
      {state?.error && <div className="alert alert-danger" role="alert">{state.error}</div>}
    </form>
  );
}

export function Submit({ children, variant = "primary", size, block, name, value }: { children: ReactNode; variant?: "primary" | "secondary" | "ghost" | "danger"; size?: "sm" | "md" | "lg"; block?: boolean; name?: string; value?: string }) {
  const { pending } = useFormStatus();
  return <Button type="submit" variant={variant} size={size} block={block} disabled={pending} name={name} value={value}>{pending ? "Working…" : children}</Button>;
}
