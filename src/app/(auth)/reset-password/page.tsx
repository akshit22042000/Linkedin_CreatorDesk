import Link from "next/link";
import { ActionForm, Input, Submit } from "@/components/ui";
import { AuthShell } from "@/components/shell/AuthShell";
import { peekToken } from "@/server/services/security";
import { resetPasswordAction } from "../actions";

export default async function ResetPassword({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams;
  const valid = token ? await peekToken(token, "reset_password") : false;
  return (
    <AuthShell title="Choose a new password" subtitle={<Link href="/login">Back to log in</Link>}>
      {!valid ? (
        <div className="stack"><div className="alert alert-danger">This reset link is invalid, already used, or older than 1 hour.</div><Link href="/forgot-password" className="btn btn-primary">Send a new link</Link></div>
      ) : (
        <ActionForm action={resetPasswordAction}>
          <input type="hidden" name="token" value={token} />
          <Input label="New password" name="password" type="password" minLength={8} required autoComplete="new-password" hint="At least 8 characters" />
          <Input label="Confirm new password" name="confirm" type="password" minLength={8} required autoComplete="new-password" />
          <p className="xs muted" style={{ margin: 0 }}>You&apos;ll be signed out on every device.</p>
          <Submit block size="lg">Save new password</Submit>
        </ActionForm>
      )}
    </AuthShell>
  );
}
