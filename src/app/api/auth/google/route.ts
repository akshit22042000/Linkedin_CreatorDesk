import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { googleAuthUrl, googleEnabled } from "@/server/auth/google";
import { randomToken } from "@/lib/crypto";

export async function GET() {
  if (!googleEnabled()) return NextResponse.redirect(new URL("/login?error=Google+sign-in+is+not+configured", process.env.APP_URL ?? "http://localhost:3000"));
  const state = randomToken(16);
  (await cookies()).set("cd_oauth_state", state, { httpOnly: true, sameSite: "lax", maxAge: 600, path: "/" });
  return NextResponse.redirect(googleAuthUrl(state));
}
