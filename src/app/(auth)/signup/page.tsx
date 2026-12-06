import { ActionForm, ButtonLink, Card, Checkbox, Input, Select, Submit } from "@/components/ui";
import { signupAction } from "../actions";
import { googleEnabled } from "@/server/auth/google";

const ROLES = [{ value: "creator", label: "Creator" }, { value: "brand", label: "Brand" }, { value: "agency", label: "Agency" }, { value: "manager", label: "Talent manager" }];

export default async function Signup({ searchParams }: { searchParams: Promise<{ role?: string }> }) {
  const { role } = await searchParams;
  return (
    <main className="auth-wrap stack">
      <h1>Create your account</h1>
      <Card>
        <ActionForm action={signupAction}>
          <Select label="I am a" name="role" options={ROLES} defaultValue={role ?? "creator"} />
          <Input label="Full name" name="name" required />
          <Input label="Work email" name="email" type="email" required />
          <Input label="Password" name="password" type="password" minLength={8} required hint="At least 8 characters" />
          <Input label="Company / agency name" name="orgName" hint="Brands and agencies only" />
          <Checkbox name="consent" required label={<span className="small">I agree to the <a href="/terms" target="_blank">Terms</a> and consent to processing of my data as described in the <a href="/privacy" target="_blank">Privacy Policy</a> (DPDP Act, 2023).</span>} />
          <Submit block>Create account</Submit>
        </ActionForm>
        {googleEnabled() && <><hr className="divider" /><ButtonLink href="/api/auth/google" block>Sign up with Google</ButtonLink></>}
      </Card>
      <p className="small">Already have an account? <a href="/login">Log in</a></p>
    </main>
  );
}
