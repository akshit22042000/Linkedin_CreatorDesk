import type { ReactNode, SelectHTMLAttributes } from "react";
import { Field } from "./Input";

export function Select({ label, hint, options, placeholder, ...rest }: { label?: ReactNode; hint?: ReactNode; placeholder?: string; options: { value: string; label: string }[] } & SelectHTMLAttributes<HTMLSelectElement>) {
  const id = rest.id ?? rest.name;
  const el = (
    <select id={id} className="select" {...rest}>
      {placeholder != null && <option value="">{placeholder}</option>}
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
  return label || hint ? <Field label={label} hint={hint} htmlFor={id}>{el}</Field> : el;
}
