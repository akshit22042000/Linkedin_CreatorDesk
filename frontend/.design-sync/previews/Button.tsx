import { Button } from "creatordesk-ui";

export const Variants = () => (
  <div className="row">
    <Button>Send offer</Button>
    <Button variant="secondary">Save draft</Button>
    <Button variant="ghost">Cancel</Button>
    <Button variant="danger">Withdraw application</Button>
  </div>
);

export const Small = () => (
  <div className="row">
    <Button size="sm">Approve</Button>
    <Button size="sm" variant="secondary">Request changes</Button>
    <Button size="sm" variant="ghost">View brief</Button>
  </div>
);

export const Disabled = () => (
  <div className="row">
    <Button disabled>Working…</Button>
    <Button variant="secondary" disabled>Locked</Button>
  </div>
);

export const Block = () => (
  <div style={{ maxWidth: 320 }}>
    <Button block>Apply to campaign</Button>
  </div>
);
