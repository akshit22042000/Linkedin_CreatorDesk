/**
 * "Sign In with LinkedIn using OpenID Connect" — LinkedIn's official login product. Read-only identity
 * (sub, name, email, picture); no posting, no scraping. Enabled when LINKEDIN_CLIENT_ID/SECRET are set.
 * Redirect URL to register in the LinkedIn developer app: {APP_URL}/api/auth/linkedin/callback
 */
export const linkedinEnabled = () => Boolean(process.env.LINKEDIN_CLIENT_ID && process.env.LINKEDIN_CLIENT_SECRET);
const redirectUri = () => `${(process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "")}/api/auth/linkedin/callback`;

export function linkedinAuthUrl(state: string) {
  const p = new URLSearchParams({ response_type: "code", client_id: process.env.LINKEDIN_CLIENT_ID!, redirect_uri: redirectUri(), state, scope: "openid profile email" });
  return `https://www.linkedin.com/oauth/v2/authorization?${p}`;
}

export type LinkedInUser = { sub: string; name: string; email?: string; email_verified?: boolean; picture?: string };
export async function linkedinExchange(code: string): Promise<LinkedInUser> {
  const tok = await fetch("https://www.linkedin.com/oauth/v2/accessToken", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "authorization_code", code, client_id: process.env.LINKEDIN_CLIENT_ID!, client_secret: process.env.LINKEDIN_CLIENT_SECRET!, redirect_uri: redirectUri() }),
  });
  if (!tok.ok) throw new Error("LinkedIn token exchange failed");
  const { access_token } = (await tok.json()) as { access_token: string };
  const info = await fetch("https://api.linkedin.com/v2/userinfo", { headers: { authorization: `Bearer ${access_token}` } });
  if (!info.ok) throw new Error("LinkedIn userinfo failed");
  return info.json();
}
