import { Submit } from "creatordesk-ui";

export const Variants = () => (
  <form className="row" style={{ gap: 8 }} onSubmit={(e) => e.preventDefault()}>
    <Submit>Approve draft</Submit>
    <Submit variant="secondary">Request changes</Submit>
    <Submit variant="danger" size="sm">Raise dispute</Submit>
  </form>
);

export const Block = () => (
  <form style={{ maxWidth: 360 }} onSubmit={(e) => e.preventDefault()}><Submit block>Sign in</Submit></form>
);
