"use client";
import { useState } from "react";
export function FileDrop({ name, accept, label = "Drop a file or click to browse", multiple, required }: { name: string; accept?: string; label?: string; multiple?: boolean; required?: boolean }) {
  const [drag, setDrag] = useState(false);
  const [names, setNames] = useState<string[]>([]);
  return (
    <label className="filedrop" data-drag={drag} onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
      onDrop={(e) => { e.preventDefault(); setDrag(false); const input = e.currentTarget.querySelector("input"); if (input && e.dataTransfer.files.length) { input.files = e.dataTransfer.files; setNames([...e.dataTransfer.files].map((f) => f.name)); } }}>
      <input type="file" name={name} accept={accept} multiple={multiple} required={required} onChange={(e) => setNames([...(e.target.files ?? [])].map((f) => f.name))} />
      <span className="small">{names.length ? names.join(", ") : label}</span>
    </label>
  );
}
