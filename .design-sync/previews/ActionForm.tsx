import { ActionForm, Submit, Input, Select, ToastProvider } from "creatordesk-ui";

const noop = async () => null;

export const CounterOffer = () => (
  <ToastProvider>
    <div style={{ maxWidth: 420 }}>
      <ActionForm action={noop}>
        <Input name="price" label="Counter price (₹)" defaultValue="35000" />
        <Select name="rights" label="Usage rights" defaultValue="30" options={[{ value: "30", label: "30 days organic" }, { value: "90", label: "90 days + paid boost" }]} />
        <div className="row"><Submit>Send counter-offer</Submit></div>
      </ActionForm>
    </div>
  </ToastProvider>
);
