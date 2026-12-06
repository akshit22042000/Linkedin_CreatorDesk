import { Checkbox } from "creatordesk-ui";

export const Consent = () => (
  <div className="stack-sm" style={{ maxWidth: 480 }}>
    <Checkbox name="dpdp" defaultChecked label="I agree to the processing of my data under the DPDP Act" />
    <Checkbox name="gst" label="I am registered under GST" />
    <Checkbox name="off" disabled label="Show rates publicly (Gold tier and above)" />
  </div>
);
