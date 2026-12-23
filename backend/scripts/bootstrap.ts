/**
 * First-time setup of a real database: migrations, reference lists, and optionally an admin.
 *   npm run db:bootstrap                       lists only
 *   npm run db:bootstrap -- you@example.com    also makes that existing account an admin (sign up on the site first)
 */
import { eq } from "drizzle-orm";
import { db, ensureMigrated } from "../src/server/db/client";
import { users } from "../src/server/db/schema";
import { insertReferenceData } from "../src/server/reference-data";

await ensureMigrated();
await insertReferenceData();
console.log("Database ready: tables, niches, post types, TDS sections and default settings are in place.");
const email = process.argv[2]?.trim().toLowerCase();
if (email) {
  const [u] = await db.update(users).set({ isAdmin: true }).where(eq(users.email, email)).returning({ id: users.id });
  console.log(u ? `${email} is now an admin.` : `No account for ${email}. Sign up on the site first, then run this again.`);
  if (!u) process.exit(1);
}
process.exit(0);
