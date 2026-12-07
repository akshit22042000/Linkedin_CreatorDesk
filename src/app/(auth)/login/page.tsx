import Link from "next/link";
import { ActionForm, ButtonLink, Input, Submit } from "@/components/ui";
import { AuthShell } from "@/components/shell/AuthShell";
import { loginAction } from "../actions";
import { googleEnabled } from "@/server/auth/google";
import { linkedinEnabled } from "@/server/auth/linkedin";

const DEMO = [["Brand owner", "brand@demo.in", "PaisaPlus"], ["Agency", "agency@demo.in", "2 client brands"], ["Creator", "creator@demo.in", "Aarav Sharma"], ["Talent manager", "manager@demo.in", "4 creators"], ["Admin", "admin@demo.in", "All queues"]];

export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string; error?: string; reset?: string }> }) {
  const sp = await searchParams;
  const demo = process.env.NODE_ENV !== "production" || process.env.DEMO_LOGIN === "1";
  return (
    <AuthShell title="Welcome back" subtitle={<>New here? <Link href="/signup">Create an account</Link></>}>
      {sp.error && <div className="alert alert-danger">{sp.error}</div>}
      {sp.reset && <div className="alert alert-success">Password changed. Log in with your new password.</div>}
      <ActionForm action={loginAction}>
        <input type="hidden" name="next" value={sp.next ?? ""} />
        <Input label="Email" name="email" type="email" required autoComplete="email" />
        <Input label="Password" name="password" type="password" required autoComplete="current-password" />
        <Link href="/forgot-password" className="small" style={{ alignSelf: "flex-end", marginTop: -8 }}>Forgot password?</Link>
        <Submit block size="lg">Log in</Submit>
      </ActionForm>
      {(googleEnabled() || linkedinEnabled()) && <div className="divider" style={{ margin: 0 }} />}
      {linkedinEnabled() && <ButtonLink href="/api/auth/linkedin" block>Continue with LinkedIn</ButtonLink>}
      {googleEnabled() && <ButtonLink href="/api/auth/google" block>Continue with Google</ButtonLink>}
      {demo && (
        <div className="card card-flat stack-sm">
          <div className="row-between"><strong className="small">Try a demo account</strong><span className="xs muted">password <code>demo1234</code></span></div>
          <div className="grid-2" style={{ gap: 8 }}>
            {DEMO.map(([r, e, d]) => <a key={e} href={`/api/auth/demo?email=${e}`} className="demo-btn"><strong className="small">{r}</strong><span className="xs muted">{d}</span></a>)}
          </div>
        </div>
      )}
    </AuthShell>
  );
}
