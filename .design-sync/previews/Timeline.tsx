import { Timeline } from "creatordesk-ui";

export const DealActivity = () => (
  <div style={{ maxWidth: 520 }}>
    <Timeline items={[
      { id: "1", title: "Offer accepted", when: "2 Dec, 10:14", body: "PaisaPlus accepted the counter-offer of ₹40,000 for one carousel." },
      { id: "2", title: "Draft submitted (v1)", when: "5 Dec, 18:02", body: "Compliance: 7/8 checks passed — add #ad disclosure." },
      { id: "3", title: "Changes requested", when: "6 Dec, 11:30", body: "By Meera (brand manager): tighten the CTA." },
      { id: "4", title: "Draft approved (v2)", when: "7 Dec, 09:45" },
    ]} />
  </div>
);
