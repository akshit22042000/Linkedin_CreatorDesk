import { beforeAll, describe, expect, it } from "vitest";
import { app } from "@/app";
import { internalKey } from "@/env";
import { decrypt } from "@/lib/crypto";
import { db, setupDb } from "./helpers";

beforeAll(setupDb);
const form = (o: Record<string, string | string[]>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) for (const x of [v].flat()) f.append(k, x); return f; };
const rpc = (path: string, body: FormData | string, cookie = "", key = internalKey()) => app.request(`/rpc/${path}`, { method: "POST", body, headers: { "x-internal-key": key, cookie, ...(typeof body === "string" ? { "content-type": "application/json" } : {}) } });

describe("frontend ↔ backend boundary", () => {
  it("refuses callers without the shared key", async () => {
    expect((await rpc("page/landing", "{}", "", "wrong")).status).toBe(401);
  });
  it("sends signed-out visitors to the login page", async () => {
    expect(await (await rpc("page/creatorHome", "{}")).json()).toMatchObject({ kind: "redirect", to: "/login" });
  });
  it("signs up a creator and saves PAN during onboarding", async () => {
    const up = await (await rpc("action/auth.signupAction", form({ name: "Asha Rao", email: "asha@example.test", password: "testpass123", role: "creator", consent: "on" }))).json();
    expect(up).toMatchObject({ kind: "redirect", to: "/creator/onboarding" });
    const cookie = up.cookies.map((c: { name: string; value: string }) => `${c.name}=${encodeURIComponent(c.value)}`).join("; ");
    const saved = await (await rpc("action/creator.saveProfileAction", form({ name: "Asha Rao", linkedinUrl: "https://www.linkedin.com/in/asha", headline: "Finance creator", city: "Pune", niches: ["finance"], followers: "12000", pan: "ABCDE1234F", onboarding: "1" }), cookie)).json();
    expect(saved.data.json).toMatchObject({ ok: true, redirect: "/creator/profile" });
    const c = await db.query.creators.findFirst({ where: (t, { eq }) => eq(t.linkedinUrl, "https://www.linkedin.com/in/asha") });
    expect(decrypt(c!.panEnc!)).toBe("ABCDE1234F");
  });
});
