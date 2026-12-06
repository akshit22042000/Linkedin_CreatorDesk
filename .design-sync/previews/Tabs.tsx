import { Tabs } from "creatordesk-ui";

export const DealTabs = () => (
  <div style={{ maxWidth: 560 }}>
    <Tabs tabs={[
      { key: "overview", label: "Overview", content: <p style={{ marginTop: 12 }}>Stage: <b>Draft submitted</b>. Next action: brand reviews the draft by 14 Dec.</p> },
      { key: "content", label: "Content", content: <p>Draft v2</p> },
      { key: "payments", label: "Payments", content: <p>Invoice AS/25-26/008</p> },
      { key: "messages", label: "Messages", content: <p>3 messages</p> },
    ]} />
  </div>
);

export const InitialTab = () => (
  <div style={{ maxWidth: 560 }}>
    <Tabs initial="rates" tabs={[
      { key: "profile", label: "Profile", content: <p>Profile</p> },
      { key: "rates", label: "Rates", content: <p style={{ marginTop: 12 }}>Text post ₹18,000 · Carousel ₹25,000 · Video ₹35,000</p> },
      { key: "portfolio", label: "Portfolio", content: <p>Portfolio</p> },
    ]} />
  </div>
);
