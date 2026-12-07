"use client";
import { useState } from "react";

/** Read-only text with a Copy button. */
export function CopyField({ value, label = "Copy" }: { value: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="row" style={{ flexWrap: "nowrap" }}>
      <input className="input grow mono" readOnly value={value} aria-label="Link" onFocus={(e) => e.currentTarget.select()} />
      <button type="button" className="btn btn-secondary" onClick={async () => { await navigator.clipboard.writeText(value).catch(() => undefined); setDone(true); setTimeout(() => setDone(false), 1500); }}>{done ? "Copied" : label}</button>
    </div>
  );
}
