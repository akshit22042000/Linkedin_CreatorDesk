import { ButtonLink } from "creatordesk-ui";

export const Variants = () => (
  <div className="row" style={{ gap: 8 }}>
    <ButtonLink href="/brand/campaigns/new">New campaign</ButtonLink>
    <ButtonLink href="/kit/aarav-sharma" variant="secondary">View media kit</ButtonLink>
    <ButtonLink href="/creator/ledger" variant="ghost">Open ledger</ButtonLink>
  </div>
);

export const Small = () => (
  <div className="row" style={{ gap: 8 }}>
    <ButtonLink href="/deals/1" size="sm">Open deal</ButtonLink>
    <ButtonLink href="/api/invoices/1/pdf" size="sm" variant="secondary">Download PDF</ButtonLink>
  </div>
);
