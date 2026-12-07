import Link from "next/link";
import { AuthShell } from "@/components/shell/AuthShell";
import { verifyEmail } from "@/server/services/security";
import { errorMessage } from "@/server/action";

export default async function VerifyEmail({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams;
  let err: string | null = null;
  try { await verifyEmail(token); } catch (e) { err = errorMessage(e); }
  return (
    <AuthShell title={err ? "Link didn't work" : "Email confirmed"} subtitle={null}>
      {err ? <div className="alert alert-danger">{err} You can send a fresh link from Settings once you&apos;re logged in.</div> : <div className="alert alert-success">Thanks — your email address is confirmed.</div>}
      <Link href="/" className="btn btn-primary btn-lg">Continue to CreatorDesk</Link>
    </AuthShell>
  );
}
