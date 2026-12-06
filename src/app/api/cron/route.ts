import { NextResponse } from "next/server";
import { runDueJobs } from "@/server/jobs/runner";

/** External scheduler hook (e.g. Vercel Cron): `Authorization: Bearer $CRON_SECRET`. */
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new NextResponse("Unauthorized", { status: 401 });
  return NextResponse.json(await runDueJobs());
}
export const GET = POST;
