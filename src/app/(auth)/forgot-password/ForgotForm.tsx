"use client";
import { ActionForm, Input, Submit } from "@/components/ui";
import { forgotPasswordAction } from "../actions";

export function ForgotForm() {
  return (
    <ActionForm action={forgotPasswordAction} reset>
      {(st) => <>
        {st?.ok && <div className="alert alert-success">{st.message}</div>}
        <Input label="Email" name="email" type="email" required autoComplete="email" />
        <Submit block size="lg">Send reset link</Submit>
      </>}
    </ActionForm>
  );
}
