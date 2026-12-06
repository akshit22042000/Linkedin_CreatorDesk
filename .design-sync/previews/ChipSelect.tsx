import { ChipSelect } from "creatordesk-ui";

export const Niches = () => (
  <div style={{ maxWidth: 520 }}>
    <ChipSelect name="niches" label="Niches" selected={["fintech", "careers"]} options={[
      { value: "fintech", label: "Fintech" }, { value: "careers", label: "Careers" }, { value: "devtools", label: "Dev tools" },
      { value: "saas", label: "SaaS" }, { value: "marketing", label: "Marketing" }, { value: "hr", label: "HR & people" },
    ]} />
  </div>
);
