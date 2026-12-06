import { Avatar } from "creatordesk-ui";

export const Sizes = () => (
  <div className="row" style={{ gap: 12, alignItems: "center" }}>
    <Avatar name="Aarav Sharma" size={24} />
    <Avatar name="Priya Iyer" size={36} />
    <Avatar name="Rohan Mehta" size={48} />
    <Avatar name="Kavya Nair" size={64} />
  </div>
);

export const WithName = () => (
  <div className="stack-sm" style={{ maxWidth: 320 }}>
    {[["Aarav Sharma", "Fintech · Mumbai"], ["Neha Gupta", "Careers · Bengaluru"], ["Vikram Singh", "Dev tools · Pune"]].map(([n, s]) => (
      <div key={n} className="row" style={{ gap: 10, alignItems: "center" }}>
        <Avatar name={n} />
        <div><div style={{ fontWeight: 600 }}>{n}</div><div className="xs muted">{s}</div></div>
      </div>
    ))}
  </div>
);
