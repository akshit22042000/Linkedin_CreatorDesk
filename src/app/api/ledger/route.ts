import { NextResponse } from "next/server";
import { getCtx } from "@/server/auth/ctx";
import { ledgerCsv } from "@/server/services/money";
import { errorMessage } from "@/server/action";

/** CSV export of the creator ledger (invoices + off-platform deals). */
export async function GET(req: Request) {
  const ctx = await getCtx();
  if (!ctx) return new NextResponse("Unauthorized", { status: 401 });
  const creatorId = new URL(req.url).searchParams.get("creator") ?? ctx.creatorId;
  if (!creatorId) return new NextResponse("No creator profile", { status: 400 });
  try {
    const csv = await ledgerCsv(ctx, creatorId);
    return new NextResponse(csv, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="creatordesk-ledger-${new Date().toISOString().slice(0, 10)}.csv"` } });
  } catch (e) { return new NextResponse(errorMessage(e), { status: 403 }); }
}
