import Link from "next/link";
import { AuthShell } from "@/components/shell/AuthShell";
import { ForgotForm } from "./ForgotForm";

export default function ForgotPassword() {
  return (
    <AuthShell title="Reset your password" subtitle={<>Remembered it? <Link href="/login">Back to log in</Link></>}>
      <p className="small muted" style={{ margin: 0 }}>Enter the email you signed up with. We&apos;ll send a link to choose a new password.</p>
      <ForgotForm />
    </AuthShell>
  );
}
