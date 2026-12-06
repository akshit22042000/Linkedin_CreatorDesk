import { Stepper } from "creatordesk-ui";

export const Onboarding = () => (
  <div style={{ maxWidth: 640 }}>
    <Stepper steps={["LinkedIn profile", "Niches", "Audience", "Location", "Availability"]} current={2} />
  </div>
);

export const CampaignBuilder = () => (
  <div style={{ maxWidth: 640 }}>
    <Stepper steps={["Brief", "Deliverables", "Budget", "Review"]} current={3} />
  </div>
);
