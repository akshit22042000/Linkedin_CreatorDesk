import { Field } from "creatordesk-ui";

export const WrapsCustomControl = () => (
  <div style={{ maxWidth: 360 }}>
    <Field label="Payment terms" hint="Days after invoice date" htmlFor="terms">
      <input id="terms" className="input" type="number" defaultValue={30} />
    </Field>
  </div>
);

export const WithError = () => (
  <div style={{ maxWidth: 360 }}>
    <Field label="UTR number" error="UTR should be 12–22 characters" htmlFor="utr">
      <input id="utr" className="input" defaultValue="4521" />
    </Field>
  </div>
);
