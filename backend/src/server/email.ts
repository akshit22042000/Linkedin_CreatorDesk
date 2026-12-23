/**
 * Outbound email. Provider is picked from env:
 *  - RESEND_API_KEY set → Resend HTTP API (https://resend.com), from EMAIL_FROM
 *  - otherwise → logged to the server console (dev / tests)
 * Swap in another provider by implementing `Mailer`.
 */
export type Mail = { to: string; subject: string; text: string; html?: string };
export interface Mailer { name: string; send(m: Mail): Promise<void> }

export const appUrl = () => (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");

const ConsoleMailer: Mailer = {
  name: "console",
  async send(m) { if (process.env.NODE_ENV !== "test") console.info(`[email → ${m.to}] ${m.subject}\n${m.text}`); },
};

const ResendMailer: Mailer = {
  name: "resend",
  async send(m) {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.EMAIL_FROM ?? "CreatorDesk <onboarding@resend.dev>", to: [m.to], subject: m.subject, text: m.text, html: m.html }),
    });
    if (!r.ok) throw new Error(`Resend ${r.status}: ${(await r.text()).slice(0, 200)}`);
  },
};

export const mailer = (): Mailer => (process.env.RESEND_API_KEY ? ResendMailer : ConsoleMailer);
export const emailConfigured = () => !!process.env.RESEND_API_KEY;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Simple branded layout used by every email. */
export function layout(title: string, body: string, cta?: { label: string; url: string }) {
  const html = `<!doctype html><html><body style="margin:0;background:#f4f5fb;font-family:Inter,Segoe UI,Arial,sans-serif;color:#15173a">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:12px;border:1px solid #e4e6f0">
<tr><td style="padding:28px 32px 8px;font-weight:700;font-size:16px"><span style="display:inline-block;width:24px;height:24px;border-radius:7px;background:#3a3fd0;color:#fff;text-align:center;line-height:24px;font-size:13px;margin-right:8px">C</span>CreatorDesk</td></tr>
<tr><td style="padding:8px 32px 0;font-size:20px;font-weight:700">${esc(title)}</td></tr>
<tr><td style="padding:12px 32px 8px;font-size:15px;line-height:1.55;color:#3d4060">${esc(body).replace(/\n/g, "<br>")}</td></tr>
${cta ? `<tr><td style="padding:16px 32px 8px"><a href="${esc(cta.url)}" style="display:inline-block;background:#3a3fd0;color:#fff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:8px">${esc(cta.label)}</a></td></tr>` : ""}
<tr><td style="padding:24px 32px 28px;font-size:12px;color:#7b7f9e">You get this because you have a CreatorDesk account. Manage emails in Settings → Notifications.</td></tr>
</table></td></tr></table></body></html>`;
  const text = `${title}\n\n${body}${cta ? `\n\n${cta.label}: ${cta.url}` : ""}\n\n— CreatorDesk`;
  return { html, text };
}

export async function sendEmail(to: string, subject: string, body: string, cta?: { label: string; url: string }) {
  const { html, text } = layout(subject, body, cta);
  await mailer().send({ to, subject, text, html });
}
