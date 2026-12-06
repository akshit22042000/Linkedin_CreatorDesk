import { LinkTabs } from "creatordesk-ui";

export const CampaignTabs = () => (
  <div style={{ maxWidth: 560 }}>
    <LinkTabs active="applications" tabs={[
      { key: "overview", label: "Overview", href: "?tab=overview" },
      { key: "applications", label: "Applications (12)", href: "?tab=applications" },
      { key: "pipeline", label: "Pipeline", href: "?tab=pipeline" },
    ]} />
  </div>
);
