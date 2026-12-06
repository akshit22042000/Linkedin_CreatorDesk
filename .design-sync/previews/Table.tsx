import { Table, Badge } from "creatordesk-ui";

type Inv = { id: string; no: string; brand: string; amount: string; due: string; status: "paid" | "due" | "overdue" };
const rows: Inv[] = [
  { id: "1", no: "AS/25-26/007", brand: "PaisaPlus", amount: "₹47,200", due: "12 Nov", status: "paid" },
  { id: "2", no: "AS/25-26/008", brand: "Kitebyte Cloud", amount: "₹29,500", due: "20 Dec", status: "due" },
  { id: "3", no: "AS/25-26/009", brand: "TalentBridge", amount: "₹12,150", due: "28 Nov", status: "overdue" },
];
const tone = { paid: "success", due: "warning", overdue: "danger" } as const;

export const Invoices = () => (
  <Table<Inv>
    rows={rows}
    rowKey={(r) => r.id}
    columns={[
      { key: "no", header: "Invoice", render: (r) => r.no },
      { key: "brand", header: "Brand", render: (r) => r.brand },
      { key: "due", header: "Due", render: (r) => r.due },
      { key: "amount", header: "Amount", align: "right", render: (r) => r.amount },
      { key: "status", header: "Status", render: (r) => <Badge tone={tone[r.status]}>{r.status}</Badge> },
    ]}
  />
);

export const Empty = () => (
  <Table<Inv> rows={[]} rowKey={(r) => r.id} empty="No invoices yet — raise one from a deal's Payments tab."
    columns={[{ key: "no", header: "Invoice", render: (r) => r.no }, { key: "amount", header: "Amount", align: "right", render: (r) => r.amount }]} />
);
