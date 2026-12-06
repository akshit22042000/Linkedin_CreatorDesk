import { Badge } from "creatordesk-ui";

export const Tones = () => (
  <div className="row" style={{ flexWrap: "wrap", gap: 8 }}>
    <Badge>Draft</Badge>
    <Badge tone="primary">Negotiating</Badge>
    <Badge tone="success">Paid</Badge>
    <Badge tone="warning">Due in 3 days</Badge>
    <Badge tone="danger">Overdue</Badge>
    <Badge tone="info">Self-reported</Badge>
    <Badge tone="accent">Verified</Badge>
  </div>
);

export const KarmaTiers = () => (
  <div className="row" style={{ gap: 8 }}>
    <Badge tone="bronze">Bronze</Badge>
    <Badge tone="silver">Silver</Badge>
    <Badge tone="gold">Gold</Badge>
    <Badge tone="platinum">Platinum</Badge>
  </div>
);
