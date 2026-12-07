import Link from "next/link";
import { ActionForm, ButtonLink, Checkbox, Input, Submit } from "@/components/ui";
import { AuthShell, RolePicker } from "@/components/shell/AuthShell";
import { signupAction } from "../actions";
import { googleEnabled } from "@/server/auth/google";
import { linkedinEnabled } from "@/server/auth/linkedin";

const ROLES = [
  { key: "creator", title: "Creator", description: "Media kit, deals, invoices" },
  { key: "brand", title: "Brand", description: "Run campaigns, book creators" },
  { key: "agency", title: "Agency", description: "Campaigns for client brands" },
  { key: "manager", title: "Talent manager", description: "Act for your roster" },
];

export default async function Signup({ searchParams }: { searchParams: Promise<{ role?: string; ref?: string }> }) {
  const { role, ref } = await searchParams;
  return (
    <AuthShell title="Create your account" subtitle={<>Already have one? <Link href="/login">Log in</Link></>}>
      {ref && <div className="alert alert-success small">You were invited by a CreatorDesk member. Welcome!</div>}
      <ActionForm action={signupAction}>
        <input type="hidden" name="ref" value={(ref ?? "").slice(0, 16)} />
        <RolePicker name="role" roles={ROLES} value={ROLES.some((r) => r.key === role) ? role! : "creator"} />
        <Input label="Full name" name="name" required autoComplete="name" />
        <Input label="Work email" name="email" type="email" required autoComplete="email" />
        <Input label="Password" name="password" type="password" minLength={8} required hint="At least 8 characters" autoComplete="new-password" />
        <Input label="Company / agency name" name="orgName" hint="Brands and agencies only" />
        <Checkbox name="consent" required label={<span className="small">I agree to the <a href="/terms" target="_blank">Terms</a> and consent to processing of my data as described in the <a href="/privacy" target="_blank">Privacy Policy</a> (DPDP Act, 2023).</span>} />
        <Submit block size="lg">Create account</Submit>
      </ActionForm>
      {linkedinEnabled() && <ButtonLink href="/api/auth/linkedin" block>Sign up with LinkedIn (creators)</ButtonLink>}
      {googleEnabled() && <ButtonLink href="/api/auth/google" block>Sign up with Google</ButtonLink>}
    </AuthShell>
  );
}
