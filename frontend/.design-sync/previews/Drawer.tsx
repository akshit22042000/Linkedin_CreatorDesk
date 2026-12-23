import { useEffect, useRef } from "react";
import { Drawer, Badge } from "creatordesk-ui";

const AutoOpen = ({ children }: { children: React.ReactNode }) => {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.querySelector("button")?.click(); }, []);
  return <div ref={ref} style={{ position: "relative", height: 460, transform: "translateZ(0)", overflow: "hidden" }}>{children}</div>;
};

export const ApplicationDetail = () => (
  <AutoOpen>
    <Drawer trigger="View application" title="Aarav Sharma">
      <div className="stack">
        <div className="row" style={{ gap: 8 }}><Badge tone="gold">Gold</Badge><Badge tone="accent">Verified insights</Badge></div>
        <p className="small muted">Fintech · Mumbai · 48.2k followers · 4.8% ER</p>
        <p>I'd show my own Autopay setup step by step in a 6-slide carousel, ending with how to cancel a mandate.</p>
        <p><b>Quoted:</b> ₹32,000 (budget ₹15,000–₹40,000)</p>
      </div>
    </Drawer>
  </AutoOpen>
);
