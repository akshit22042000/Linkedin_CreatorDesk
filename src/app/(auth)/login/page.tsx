import { ActionForm, ButtonLink, Card, Input, Submit } from "@/components/ui";
import { loginAction } from "../actions";
import { googleEnabled } from "@/server/auth/google";

const DEMO = [["Brand owner", "brand@demo.in"], ["Agency", "agency@demo.in"], ["Creator", "creator@demo.in"], ["Talent manager", "manager@demo.in"], ["Admin", "admin@demo.in"]];

export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const sp = await searchParams;
  const demo = process.env.NODE_ENV !== "production" || process.env.DEMO_LOGIN === "1";
  return (
    <main className="auth-wrap stack">
      <h1>Log in to CreatorDesk</h1>
      {sp.error && <div className="alert alert-danger">{sp.error}</div>}
      <Card>
        <ActionForm action={loginAction}>
          <input type="hidden" name="next" value={sp.next ?? ""} />
          <Input label="Email" name="email" type="email" required autoComplete="email" />
          <Input label="Password" name="password" type="password" required autoComplete="current-password" />
          <Submit block>Log in</Submit>
        </ActionForm>
        <hr className="divider" />
        {googleEnabled() ? <ButtonLink href="/api/auth/google" block>Continue with Google</ButtonLink> : <p className="xs muted">Google sign-in appears when GOOGLE_CLIENT_ID is configured.</p>}
      </Card>
      <p className="small">New here? <a href="/signup">Create an account</a></p>
      <Card title="Demo logins" flat>
        <p className="xs muted">Password for all: <code>demo1234</code></p>
        <ul className="small">{DEMO.map(([r, e]) => <li key={e}>{r}: <code>{e}</code>{demo && <> · <a href={`/api/auth/demo?email=${e}`}>one-click login</a></>}</li>)}</ul>
      </Card>
    </main>
  );
}
