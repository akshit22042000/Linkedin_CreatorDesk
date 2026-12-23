"use server";
import { backend, backendUrl } from "./backend";

/** Permission for this visitor's browser to send files straight to the backend for the next few minutes. */
export async function uploadTicket(): Promise<{ url: string; ticket: string } | null> {
  const r = await backend<{ ticket: string | null }>("upload-ticket", "{}");
  return r.kind === "data" && r.data.ticket ? { url: `${backendUrl()}/uploads`, ticket: r.data.ticket } : null;
}
