import { Card, Badge, Button } from "creatordesk-ui";

export const WithTitleAndActions = () => (
  <div style={{ maxWidth: 520 }}>
    <Card title="UPI Autopay launch" actions={<Badge tone="success">Open</Badge>}>
      <p className="small muted">PaisaPlus · Fintech · Applications close 18 Dec</p>
      <p>Looking for 5 finance creators to explain UPI Autopay mandates in a first-person carousel. Budget ₹15,000–₹40,000 per creator.</p>
      <div className="row"><Button size="sm">Apply</Button><Button size="sm" variant="ghost">View brief</Button></div>
    </Card>
  </div>
);

export const Simple = () => (
  <div style={{ maxWidth: 520 }}>
    <Card title="Get started">
      <p>Complete your brand profile and guidelines so every campaign brief inherits them.</p>
    </Card>
  </div>
);

export const Flat = () => (
  <div style={{ maxWidth: 520 }}>
    <Card flat>
      <p className="small">#ad Here's how I set up UPI Autopay in 2 minutes — and cancelled it from the app without calling the bank. @PaisaPlus #PaisaPlusAutopay</p>
    </Card>
  </div>
);
