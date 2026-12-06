import { Fragment } from "react";
export function Stepper({ steps, current }: { steps: string[]; current: number }) {
  return (
    <ol className="stepper">
      {steps.map((s, i) => (
        <Fragment key={s}>
          {i > 0 && <span className="sep" aria-hidden />}
          <li data-state={i < current ? "done" : i === current ? "current" : "todo"}><span className="dot">{i < current ? "✓" : i + 1}</span>{s}</li>
        </Fragment>
      ))}
    </ol>
  );
}
