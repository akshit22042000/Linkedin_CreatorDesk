import { requireCtx } from "@/server/auth/ctx";
import { orgSeats } from "@/server/services/brands";
import { ActionForm, Badge, Card, Input, Select, Submit, Table } from "@/components/ui";
import { addSeatAction, removeSeatAction } from "../actions";

export default async function Team() {
  const ctx = await requireCtx();
  const seats = await orgSeats(ctx);
  const owner = ctx.seatRole === "owner";
  return (
    <div className="stack">
      <div className="page-head"><div><h1>Team seats</h1><p>Owners manage seats and settings; managers run campaigns; viewers have read-only access.</p></div></div>
      <Table rowKey={(r) => r.userId} rows={seats} columns={[
        { key: "n", header: "Name", render: (r) => r.name }, { key: "e", header: "Email", render: (r) => r.email },
        { key: "r", header: "Seat", render: (r) => <Badge tone={r.seatRole === "owner" ? "primary" : "neutral"}>{r.seatRole}</Badge> },
        { key: "a", header: "", render: (r) => owner && r.userId !== ctx.user.id ? <ActionForm action={removeSeatAction} className="row"><input type="hidden" name="userId" value={r.userId} /><Submit variant="ghost" size="sm">Remove</Submit></ActionForm> : null },
      ]} />
      {owner && (
        <Card title="Add a teammate">
          <ActionForm action={addSeatAction} reset className="grid-4">
            <Input label="Name" name="name" /><Input label="Email" name="email" type="email" required />
            <Select label="Seat" name="seatRole" options={[{ value: "manager", label: "Manager" }, { value: "viewer", label: "Viewer" }, { value: "owner", label: "Owner" }]} />
            <div style={{ alignSelf: "end" }}><Submit>Add</Submit></div>
          </ActionForm>
        </Card>
      )}
    </div>
  );
}
