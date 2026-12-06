import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db/client";
import { brands, brandGuidelines, creators, orgMembers, orgs, users } from "../db/schema";
import { hashPassword, verifyPassword, randomToken } from "@/lib/crypto";
import { slugify } from "@/lib/format";
import { UserError } from "../authz";
import { audit } from "../audit";

export const SignupSchema = z.object({
  name: z.string().min(2).max(80),
  email: z.string().email().transform((e) => e.toLowerCase()),
  password: z.string().min(8, "Password must be at least 8 characters"),
  role: z.enum(["brand", "agency", "creator", "manager"]),
  orgName: z.string().max(120).optional(),
  consent: z.literal(true, { message: "Please accept the terms and privacy policy" }),
});

export async function uniqueSlug(base: string, exists: (s: string) => Promise<boolean>) {
  const root = slugify(base) || "user";
  for (let i = 0; i < 50; i++) {
    const s = i === 0 ? root : `${root}-${i + 1}`;
    if (!(await exists(s))) return s;
  }
  return `${root}-${randomToken(4).toLowerCase()}`;
}

/** Creates the user plus the org/brand they need for their role. */
export async function createAccount(input: z.input<typeof SignupSchema> & { googleSub?: string; avatarUrl?: string; passwordless?: boolean; skipOrg?: boolean }) {
  const d = input.passwordless ? { ...input, email: input.email.toLowerCase(), consent: true as const } : SignupSchema.parse(input);
  const existing = await db.query.users.findFirst({ where: eq(users.email, d.email) });
  if (existing) throw new UserError("An account with this email already exists");
  return db.transaction(async (tx) => {
    const [u] = await tx.insert(users).values({
      email: d.email, name: d.name, role: d.role, passwordHash: input.passwordless ? null : hashPassword(d.password),
      googleSub: input.googleSub ?? null, avatarUrl: input.avatarUrl ?? null, consentAt: new Date(),
    }).returning();
    if (!input.skipOrg && (d.role === "brand" || d.role === "agency")) {
      const name = d.orgName?.trim() || `${d.name}'s ${d.role === "agency" ? "Agency" : "Brand"}`;
      const slug = await uniqueSlug(name, async (s) => !!(await tx.query.orgs.findFirst({ where: eq(orgs.slug, s) })));
      const [o] = await tx.insert(orgs).values({ kind: d.role, name, slug }).returning();
      await tx.insert(orgMembers).values({ orgId: o!.id, userId: u!.id, seatRole: "owner" });
      if (d.role === "brand") {
        const [b] = await tx.insert(brands).values({ orgId: o!.id, legalName: name, displayName: name }).returning();
        await tx.insert(brandGuidelines).values({ brandId: b!.id });
      }
    }
    return u!;
  });
}

export async function loginWithPassword(email: string, password: string) {
  const u = await db.query.users.findFirst({ where: eq(users.email, email.toLowerCase().trim()) });
  if (!u || u.deletedAt || !verifyPassword(password, u.passwordHash)) throw new UserError("Invalid email or password");
  if (u.status === "banned") throw new UserError("This account has been banned");
  await audit(u.id, "login", "user", u.id);
  return u;
}

export async function hasCreatorProfile(userId: string) {
  return !!(await db.query.creators.findFirst({ where: eq(creators.userId, userId), columns: { id: true } }));
}

/** Where to send a user after login. */
export function homeFor(u: { role: string; isAdmin: boolean }) {
  if (u.isAdmin && u.role === "admin") return "/admin";
  return { brand: "/brand", agency: "/brand", creator: "/creator", manager: "/manager", admin: "/admin" }[u.role] ?? "/";
}
