import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";

type FieldProps = { label?: ReactNode; hint?: ReactNode; error?: string };
export function Field({ label, hint, error, children, htmlFor }: FieldProps & { children: ReactNode; htmlFor?: string }) {
  return (
    <div className="field">
      {label && <label htmlFor={htmlFor}>{label}</label>}
      {children}
      {hint && <span className="hint">{hint}</span>}
      {error && <span className="err">{error}</span>}
    </div>
  );
}
export function Input({ label, hint, error, ...rest }: FieldProps & InputHTMLAttributes<HTMLInputElement>) {
  const id = rest.id ?? rest.name;
  const el = <input id={id} className="input" {...rest} />;
  return label || hint || error ? <Field label={label} hint={hint} error={error} htmlFor={id}>{el}</Field> : el;
}
export function Textarea({ label, hint, error, ...rest }: FieldProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = rest.id ?? rest.name;
  return <Field label={label} hint={hint} error={error} htmlFor={id}><textarea id={id} className="textarea" {...rest} /></Field>;
}
export function Checkbox({ label, ...rest }: { label: ReactNode } & InputHTMLAttributes<HTMLInputElement>) {
  return <label className="checkbox"><input type="checkbox" {...rest} /> {label}</label>;
}
/** Multi-select rendered as toggle chips (checkbox group). */
export function ChipSelect({ name, options, selected = [], label }: { name: string; options: { value: string; label: string }[]; selected?: string[]; label?: string }) {
  return (
    <Field label={label}>
      <div className="chips">
        {options.map((o) => (
          <label key={o.value}>
            <input className="chip-input" type="checkbox" name={name} value={o.value} defaultChecked={selected.includes(o.value)} />
            <span className="chip">{o.label}</span>
          </label>
        ))}
      </div>
    </Field>
  );
}
export type { SelectHTMLAttributes };
