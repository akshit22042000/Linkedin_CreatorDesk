import { NextResponse } from "next/server";
import { getCtx } from "@/server/auth/ctx";
import { invoicePdf } from "@/server/services/money";
import { errorMessage } from "@/server/action";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await getCtx();
  if (!ctx) return new NextResponse("Unauthorized", { status: 401 });
  try {
    const { bytes, name } = await invoicePdf(ctx, (await params).id);
    return new NextResponse(Buffer.from(bytes), { headers: { "content-type": "application/pdf", "content-disposition": `inline; filename="${name}"`, "cache-control": "private, no-store" } });
  } catch (e) { return new NextResponse(errorMessage(e), { status: 404 }); }
}
