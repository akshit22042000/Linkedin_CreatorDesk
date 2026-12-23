import { useEffect, useRef } from "react";
import { Modal, Input, Button } from "creatordesk-ui";

const AutoOpen = ({ children }: { children: React.ReactNode }) => {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.querySelector("button")?.click(); }, []);
  return <div ref={ref} style={{ position: "relative", height: 460, transform: "translateZ(0)", overflow: "hidden" }}>{children}</div>;
};

export const MarkPaid = () => (
  <AutoOpen>
    <Modal trigger="Mark paid" title="Mark invoice AS/25-26/008 paid" variant="primary">
      {(close) => (
        <div className="stack">
          <Input name="utr" label="UTR / reference" placeholder="e.g. 432198765012" />
          <Input name="date" label="Paid on" type="date" defaultValue="2026-12-07" />
          <div className="row" style={{ justifyContent: "flex-end", gap: 8 }}><Button variant="ghost" onClick={close}>Cancel</Button><Button>Save payment</Button></div>
        </div>
      )}
    </Modal>
  </AutoOpen>
);
