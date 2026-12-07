import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { linkedinAuthUrl, linkedinEnabled } from "@/server/auth/linkedin";
import { randomToken } from "@/lib/crypto";

/** ?mode=connect links LinkedIn to the signed-in account; otherwise it's sign-in / sign-up. */
export async function GET(req: NextRequest) {
  const base = process.env.APP_URL ?? req.nextUrl.origin;
  if (!linkedinEnabled()) return NextResponse.redirect(new URL("/login?error=LinkedIn+sign-in+is+not+configured", base));
  const state = randomToken(16);
  const c = await cookies();
  c.set("cd_li_state", state, { httpOnly: true, sameSite: "lax", maxAge: 600, path: "/" });
  c.set("cd_li_mode", req.nextUrl.searchParams.get("mode") === "connect" ? "connect" : "login", { httpOnly: true, sameSite: "lax", maxAge: 600, path: "/" });
  return NextResponse.redirect(linkedinAuthUrl(state));
}
