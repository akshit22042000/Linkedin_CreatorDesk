import { Select } from "creatordesk-ui";

const niches = [{ value: "fintech", label: "Fintech" }, { value: "careers", label: "Careers" }, { value: "devtools", label: "Dev tools" }, { value: "saas", label: "SaaS" }];

export const WithLabel = () => (
  <div style={{ maxWidth: 360 }}><Select name="niche" label="Primary niche" hint="Shown on your media kit" placeholder="Choose a niche" options={niches} /></div>
);

export const Preselected = () => (
  <div style={{ maxWidth: 360 }}><Select name="state" label="GST state" defaultValue="MH" options={[{ value: "MH", label: "Maharashtra" }, { value: "KA", label: "Karnataka" }, { value: "DL", label: "Delhi" }]} /></div>
);
