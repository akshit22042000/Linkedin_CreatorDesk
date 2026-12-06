import { requireCtx } from "@/server/auth/ctx";
import { activeBrand } from "@/server/services/brands";
import { ButtonLink, Card, EmptyState } from "@/components/ui";

export default async function BrandHome() {
  const ctx = await requireCtx();
  const b = await activeBrand(ctx);
  if (!b) return <EmptyState title="Add your first client brand" action={<ButtonLink href="/brand/clients" variant="primary">Add client</ButtonLink>} />;
  return (
    <div className="stack">
      <div className="page-head"><div><h1>{b.displayName}</h1><p>Brand dashboard</p></div></div>
      <Card title="Get started"><p>Complete your brand profile and guidelines so every campaign brief inherits them.</p><ButtonLink href="/brand/profile">Brand & guidelines</ButtonLink></Card>
    </div>
  );
}
