import { EmptyState, ButtonLink } from "creatordesk-ui";

export const WithAction = () => (
  <div style={{ maxWidth: 520 }}>
    <EmptyState title="No campaigns yet" body="Create your first campaign — paste a brief and we'll fill in the fields." action={<ButtonLink href="/brand/campaigns/new">New campaign</ButtonLink>} />
  </div>
);

export const TitleOnly = () => (
  <div style={{ maxWidth: 520 }}>
    <EmptyState title="You're all caught up" body="No proofs waiting for your peer check." />
  </div>
);
