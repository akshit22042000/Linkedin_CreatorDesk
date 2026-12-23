import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { setupDb, mkBrand, mkCreator, mkUser, db, s, buildCtx } from "./helpers";
import { loginWithPassword } from "@/server/services/auth";
import { issueToken, rateLimit, requestPasswordReset, resetPassword, verifyEmail } from "@/server/services/security";
import { canReadFile } from "@/server/file-access";
import { categoryOf, wants } from "@/server/notify";
import { gstinCheckDigit, isValidGstin } from "@/shared/india";
import { verifyPassword } from "@/lib/crypto";

beforeAll(setupDb);

describe("account security", () => {
  it("locks an account after 5 failed sign-ins, even with the right password", async () => {
    const u = await mkUser("creator");
    for (let i = 0; i < 5; i++) await expect(loginWithPassword(u.email, "wrong-password", "10.0.0.1")).rejects.toThrow(/Invalid email or password/);
    await expect(loginWithPassword(u.email, "x".repeat(8), "10.0.0.1")).rejects.toThrow(/Too many failed sign-ins/);
  });
  it("a successful sign-in clears earlier failures", async () => {
    const u = await mkUser("creator");
    for (let i = 0; i < 3; i++) await expect(loginWithPassword(u.email, "nope-nope", "10.0.0.2")).rejects.toThrow();
    await expect(loginWithPassword(u.email, "x".repeat(8), "10.0.0.2")).resolves.toMatchObject({ id: u.id });
    for (let i = 0; i < 4; i++) await expect(loginWithPassword(u.email, "nope-nope", "10.0.0.2")).rejects.toThrow(/Invalid/);
  });
  it("generic rate limiter blocks after the limit", async () => {
    const key = `t:${Date.now()}`;
    for (let i = 0; i < 3; i++) await rateLimit(key, 3, 60_000);
    await expect(rateLimit(key, 3, 60_000)).rejects.toThrow(/Too many/);
  });
  it("password reset: single use, signs out sessions, unknown emails are silent", async () => {
    await expect(requestPasswordReset("nobody@nowhere.in", "10.0.0.3")).resolves.toBeUndefined();
    const u = await mkUser("brand");
    await db.insert(s.sessions).values({ id: `sess-${u.id}`, userId: u.id, expiresAt: new Date(Date.now() + 86400000) });
    const raw = await issueToken(u.id, "reset_password");
    await resetPassword(raw, "new-password-123");
    const after = await db.query.users.findFirst({ where: eq(s.users.id, u.id) });
    expect(verifyPassword("new-password-123", after!.passwordHash)).toBe(true);
    expect(await db.query.sessions.findFirst({ where: eq(s.sessions.userId, u.id) })).toBeUndefined();
    await expect(resetPassword(raw, "another-password")).rejects.toThrow(/invalid or has expired/);
  });
  it("a newer reset link invalidates the older one", async () => {
    const u = await mkUser("creator");
    const first = await issueToken(u.id, "reset_password");
    await issueToken(u.id, "reset_password");
    await expect(resetPassword(first, "whatever-123")).rejects.toThrow();
  });
  it("email verification marks the address confirmed", async () => {
    const u = await mkUser("creator");
    await verifyEmail(await issueToken(u.id, "verify_email"));
    expect((await db.query.users.findFirst({ where: eq(s.users.id, u.id) }))!.emailVerifiedAt).toBeTruthy();
  });
});

describe("file access", () => {
  it("only the owner, teammates, deal counterparties and admins can read a private file", async () => {
    const c = await mkCreator();
    const [f] = await db.insert(s.files).values({ ownerUserId: c.user.id, key: "drafts/x", name: "draft.pdf", mime: "application/pdf", size: 1, purpose: "drafts" }).returning();
    const partner = await mkBrand();
    const stranger = await mkBrand();
    const admin = await mkUser("admin", true);
    const [k] = await db.insert(s.campaigns).values({ brandId: partner.brand.id, createdBy: partner.user.id, title: "ACL", objective: "launch", status: "open" }).returning();
    await db.insert(s.deals).values({ campaignId: k!.id, creatorId: c.creator.id, stage: "drafting" });
    expect(await canReadFile(c.ctx, f!)).toBe(true);
    expect(await canReadFile(partner.ctx, f!)).toBe(true);
    expect(await canReadFile(stranger.ctx, f!)).toBe(false);
    expect(await canReadFile(await buildCtx(admin), f!)).toBe(true);
    expect(await canReadFile(null, f!)).toBe(false);
    // a teammate of the partner brand
    const mate = await mkUser("brand");
    await db.insert(s.orgMembers).values({ orgId: partner.org.id, userId: mate.id, seatRole: "viewer" });
    expect(await canReadFile(await buildCtx(mate), f!)).toBe(true);
  });
  it("invite-only campaign briefs are hidden from creators outside the campaign", async () => {
    const b = await mkBrand();
    const [f] = await db.insert(s.files).values({ ownerUserId: b.user.id, key: "briefs/x", name: "brief.pdf", mime: "application/pdf", size: 1, purpose: "briefs" }).returning();
    await db.insert(s.campaigns).values({ brandId: b.brand.id, createdBy: b.user.id, title: "Secret", objective: "launch", status: "open", visibility: "invite", briefFileUrl: `/api/files/${f!.id}` });
    const outsider = await mkCreator();
    expect(await canReadFile(outsider.ctx, f!)).toBe(false);
    await db.update(s.campaigns).set({ visibility: "public" }).where(eq(s.campaigns.briefFileUrl, `/api/files/${f!.id}`));
    expect(await canReadFile(outsider.ctx, f!)).toBe(true);
  });
});

describe("notification preferences", () => {
  it("email on and WhatsApp off by default; categories map from types", () => {
    expect(wants({}, "payments", "email")).toBe(true);
    expect(wants({}, "payments", "whatsapp")).toBe(false);
    expect(wants({ payments: { email: false, whatsapp: true } }, "payments", "email")).toBe(false);
    expect(categoryOf("payment_reminder")).toBe("payments");
    expect(categoryOf("karma_flag")).toBe("karma");
    expect(categoryOf("offer")).toBe("deals");
  });
});

describe("GSTIN check digit", () => {
  it("accepts real-format GSTINs with a correct check digit and rejects typos", () => {
    const g = "27AAPFU0939F1Z" + gstinCheckDigit("27AAPFU0939F1Z");
    expect(g).toBe("27AAPFU0939F1ZV"); // published sample GSTIN
    expect(isValidGstin(g)).toBe(true);
    expect(isValidGstin("27AAPFU0939F1ZA")).toBe(false);
    expect(isValidGstin("45AAPFU0939F1ZV")).toBe(false); // no state 45
  });
});
