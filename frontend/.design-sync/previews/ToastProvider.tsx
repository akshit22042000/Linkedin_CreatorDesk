import { useEffect } from "react";
import { ToastProvider, useToast, Card } from "creatordesk-ui";

const Fire = () => {
  const toast = useToast();
  useEffect(() => { toast("Invoice AS/25-26/008 sent to PaisaPlus"); toast("Couldn't save — UTR is required", "error"); }, [toast]);
  return <Card title="Payments"><p className="small muted">Toasts appear bottom-right for 4 seconds.</p></Card>;
};

export const SuccessAndError = () => (
  <ToastProvider><div style={{ maxWidth: 420 }}><Fire /></div></ToastProvider>
);
