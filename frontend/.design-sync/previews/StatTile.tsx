import { StatTile } from "creatordesk-ui";

export const DashboardRow = () => (
  <div className="grid-4">
    <StatTile label="Followers" value="48.2k" sub="Verified insights" />
    <StatTile label="Avg impressions" value="12.4k" />
    <StatTile label="Engagement rate" value="4.8%" sub="Last 90 days" />
    <StatTile label="Karma" value={183} sub="62 in last 90 days" />
  </div>
);

export const Money = () => (
  <div className="grid-3">
    <StatTile label="Received" value="₹1,24,500" />
    <StatTile label="Outstanding" value="₹38,000" sub="2 invoices" />
    <StatTile label="Overdue" value={<span className="danger-text">₹12,150</span>} sub="Reminder sent" />
  </div>
);
