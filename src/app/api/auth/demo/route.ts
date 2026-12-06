import { NextResponse, type NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import { users } from "@/server/db/schema";
import { createSession } from "@/server/auth/session";
import { homeFor } from "@/server/services/auth";

const demoLoginEnabled = () => process.env.NODE_ENV !== "production" || process.env.DEMO_LOGIN === "1";

/** One-click demo login for seeded *@demo.in accounts. Disabled in production unless DEMO_LOGIN=1. */
export async function GET(req: NextRequest) {
  const email = req.nextUrl.searchParams.get("email") ?? "";
  if (!demoLoginEnabled() || !email.endsWith("@demo.in")) return new NextResponse("Not found", { status: 404 });
  const u = await db.query.users.findFirst({ where: eq(users.email, email) });
  if (!u) return new NextResponse("No such demo user — run npm run db:seed", { status: 404 });
  await createSession(u.id);
  return NextResponse.redirect(new URL(req.nextUrl.searchParams.get("next") ?? homeFor(u), req.nextUrl.origin));
}
