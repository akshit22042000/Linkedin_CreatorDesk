import { ActionForm, ChipSelect, FileDrop, Input, Select, Submit, Field } from "@/components/ui";
import type { Creator } from "@/server/services/creators";
import type { Taxonomy } from "@/server/services/taxonomy";
import { LANGUAGES } from "@/server/services/taxonomy";
import { STATES } from "@/lib/india";
import type { ActionState } from "@/components/ui/ActionForm";

const stateOpts = Object.entries(STATES).map(([v, l]) => ({ value: v, label: l }));

export function ProfileForm({ action, creator, tax, onboarding, creatorId }: { action: (p: ActionState, fd: FormData) => Promise<ActionState>; creator?: Creator | null; tax: Taxonomy; onboarding?: boolean; creatorId?: string }) {
  return (
    <ActionForm action={action}>
      {onboarding && <input type="hidden" name="onboarding" value="1" />}
      {creatorId && <input type="hidden" name="creatorId" value={creatorId} />}
      <div className="grid-2">
        <Input label="Full name" name="name" required defaultValue={creator?.name} />
        <Input label="LinkedIn profile URL" name="linkedinUrl" type="url" required placeholder="https://www.linkedin.com/in/your-handle" defaultValue={creator?.linkedinUrl} />
      </div>
      <Input label="Headline" name="headline" maxLength={220} defaultValue={creator?.headline} placeholder="e.g. Product @ fintech · writing about building in India" />
      <div className="grid-3">
        <Input label="City" name="city" defaultValue={creator?.city} />
        <Select label="State (for GST place of supply)" name="stateCode" options={stateOpts} placeholder="Select state" defaultValue={creator?.stateCode ?? ""} />
        <Input label="Followers" name="followers" type="number" min={0} required defaultValue={creator?.followers} />
      </div>
      <ChipSelect label="Niches" name="niches" options={tax.niches} selected={creator?.niches} />
      <ChipSelect label="Audience type" name="audienceTypes" options={tax.audience} selected={creator?.audienceTypes} />
      <ChipSelect label="Languages" name="languages" options={LANGUAGES.map((l) => ({ value: l, label: l }))} selected={creator?.languages ?? ["English"]} />
      <Field label="Profile photo"><FileDrop name="photo" accept="image/*" label={creator?.photoUrl ? "Replace photo" : "Upload a photo"} /></Field>
      {onboarding && (
        <>
          <h3>Tax & payout details <span className="muted small">(encrypted at rest, shown masked)</span></h3>
          <div className="grid-2">
            <Input label="PAN" name="pan" placeholder="ABCDE1234F" />
            <Input label="GSTIN (optional)" name="gstin" placeholder="29ABCDE1234F1ZW" />
            <Input label="Account holder name" name="accountName" />
            <Input label="Account number" name="accountNumber" inputMode="numeric" />
            <Input label="IFSC" name="ifsc" />
            <Input label="Bank name" name="bankName" />
            <Input label="UPI ID" name="upi" placeholder="name@okbank" />
          </div>
        </>
      )}
      <div><Submit>{onboarding ? "Create my profile" : "Save profile"}</Submit></div>
    </ActionForm>
  );
}
