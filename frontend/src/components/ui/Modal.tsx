"use client";
import { useEffect, useState, type ReactNode } from "react";
import { Button } from "./Button";

function useEsc(open: boolean, close: () => void) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, close]);
}

/** Modal with its own trigger button (keeps server pages free of client state). */
export function Modal({ trigger, title, children, variant = "secondary", size }: { trigger: ReactNode; title: string; children: ReactNode | ((close: () => void) => ReactNode); variant?: "primary" | "secondary" | "ghost" | "danger"; size?: "sm" | "md" }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  useEsc(open, close);
  return (
    <>
      <Button type="button" variant={variant} size={size} onClick={() => setOpen(true)}>{trigger}</Button>
      {open && (
        <div className="overlay" onClick={close}>
          <div className="modal" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
            <div className="row-between" style={{ marginBottom: "var(--space-4)" }}><h2 style={{ margin: 0 }}>{title}</h2><Button variant="ghost" size="sm" onClick={close} aria-label="Close">✕</Button></div>
            {typeof children === "function" ? children(close) : children}
          </div>
        </div>
      )}
    </>
  );
}

export function Drawer({ trigger, title, children }: { trigger: ReactNode; title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  useEsc(open, close);
  return (
    <>
      <Button type="button" variant="secondary" size="sm" onClick={() => setOpen(true)}>{trigger}</Button>
      {open && (
        <div className="overlay drawer-overlay" onClick={close}>
          <aside className="drawer" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
            <div className="row-between" style={{ marginBottom: "var(--space-4)" }}><h2 style={{ margin: 0 }}>{title}</h2><Button variant="ghost" size="sm" onClick={close} aria-label="Close">✕</Button></div>
            {children}
          </aside>
        </div>
      )}
    </>
  );
}
