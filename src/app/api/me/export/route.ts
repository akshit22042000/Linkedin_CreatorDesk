import { NextResponse } from "next/server";
import { getCtx } from "@/server/auth/ctx";
import { exportMyData } from "@/server/services/platform";

/** DPDP data-portability export for the signed-in user. */
export async function GET() {
  const ctx = await getCtx();
  if (!ctx) return new NextResponse("Unauthorized", { status: 401 });
  const data = await exportMyData(ctx);
  return new NextResponse(JSON.stringify(data, null, 2), { headers: { "content-type": "application/json", "content-disposition": `attachment; filename="creatordesk-my-data-${new Date().toISOString().slice(0, 10)}.json"`, "cache-control": "no-store" } });
}
