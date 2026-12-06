import { basicCounts } from "@/server/services/admin";
import { StatTile } from "@/components/ui";

export default async function AdminHome() {
  const c = await basicCounts();
  return (
    <div className="stack">
      <div className="page-head"><div><h1>Admin overview</h1><p>Platform health at a glance.</p></div></div>
      <div className="grid-4">{["creator", "brand", "agency", "manager"].map((r) => <StatTile key={r} label={`${r[0]!.toUpperCase()}${r.slice(1)} signups`} value={c[r] ?? 0} />)}</div>
    </div>
  );
}
