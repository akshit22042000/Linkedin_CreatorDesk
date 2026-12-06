import { ActionForm, Field, FileDrop, Input, Submit, Textarea } from "@/components/ui";
import type { Brand } from "@/server/services/brands";
import type { ActionState } from "@/components/ui/ActionForm";

export function BrandForm({ action, brand, gstinMasked, readOnly }: { action: (p: ActionState, fd: FormData) => Promise<ActionState>; brand?: Brand | null; gstinMasked?: string; readOnly?: boolean }) {
  return (
    <ActionForm action={action} reset={!brand}>
      {brand && <input type="hidden" name="brandId" value={brand.id} />}
      <fieldset disabled={readOnly} className="stack" style={{ border: 0, padding: 0, margin: 0 }}>
        <div className="grid-2">
          <Input label="Legal name" name="legalName" required defaultValue={brand?.legalName} />
          <Input label="Display name" name="displayName" required defaultValue={brand?.displayName} />
          <Input label="GSTIN" name="gstin" placeholder={gstinMasked && gstinMasked !== "—" ? `Saved: ${gstinMasked}` : "27AAACX1234F1Z5"} hint="Leave blank to keep current" />
          <Input label="Industry" name="industry" defaultValue={brand?.industry ?? ""} />
          <Input label="Website" name="website" type="url" defaultValue={brand?.website ?? ""} />
          <Field label="Logo"><FileDrop name="logo" accept="image/*" /></Field>
        </div>
        <Textarea label="Billing address" name="billingAddress" defaultValue={brand?.billingAddress ?? ""} />
        {!readOnly && <div><Submit>{brand ? "Save brand" : "Add client brand"}</Submit></div>}
      </fieldset>
    </ActionForm>
  );
}
