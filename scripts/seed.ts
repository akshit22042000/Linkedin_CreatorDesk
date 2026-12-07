/**
 * Seeds realistic Indian demo data: 3 brands, 1 agency with 2 clients, 25 creators, 1 talent manager with 4 creators,
 * 6 campaigns across lifecycle stages, negotiations, drafts, invoices, payments, ratings and Karma activity.
 * Idempotent only via `npm run db:reset` (wipes the PGlite dir first).
 */
import { gstinCheckDigit } from "../src/lib/india";
import { sql } from "drizzle-orm";
import { db, ensureMigrated } from "../src/server/db/client";
import * as s from "../src/server/db/schema";
import { encrypt, hashPassword } from "../src/lib/crypto";
import { computeInvoiceTax, invoiceNumber } from "../src/server/tax";
import { financialYear } from "../src/lib/india";
import { DEFAULT_KARMA, tierFor } from "../src/server/karma/rules";
import type { Stage } from "../src/server/lifecycle";
import { MAIN_PATH } from "../src/server/lifecycle";

const PW = hashPassword("demo1234");
const day = 86_400_000;
const now = Date.now();
const ago = (d: number) => new Date(now - d * day);
const ahead = (d: number) => new Date(now + d * day);
const R = (rupees: number) => Math.round(rupees * 100);
let seed = 42;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)]!;

const NICHES = [["startups", "Startups"], ["product", "Product"], ["marketing", "Marketing"], ["finance", "Finance / Investing"], ["tech-ai", "Tech / AI"], ["careers", "Careers"], ["hr", "HR"], ["sales", "Sales"], ["design", "Design"], ["founders", "Founders"], ["students", "Students"]];
const POST_TYPES = [["text-post", "Text post"], ["single-image", "Single image"], ["carousel", "Carousel / document"], ["native-video", "Native video"], ["poll", "Poll"], ["newsletter-article", "Newsletter article"], ["live-event", "LinkedIn Live / event co-host"], ["repost-commentary", "Repost with commentary"], ["comment-mention", "Comment / mention"], ["profile-banner", "Profile banner / featured"]];
const TDS = [["194J-PROF", "194J – Professional services", 1000], ["194J-TECH", "194J – Technical services", 200], ["194C-IND", "194C – Contract (individual/HUF)", 100], ["194C-OTH", "194C – Contract (others)", 200], ["194R", "194R – Benefit/perquisite (barter)", 1000], ["NONE", "No TDS", 0]] as const;

const CREATORS: [string, string, string, string[], string[], number, string][] = [
  // name, city, state, niches, audience, followers, headline
  ["Aarav Sharma", "Bengaluru", "29", ["finance", "startups"], ["early-professionals", "founders"], 48200, "Ex-PM at a neobank · writing about money for young India"],
  ["Ishita Rao", "Mumbai", "27", ["marketing", "founders"], ["marketers", "founders"], 92500, "Brand strategist · D2C growth notes"],
  ["Kabir Mehta", "Delhi", "07", ["tech-ai", "product"], ["developers", "mid-managers"], 151000, "Building with LLMs · ex-Flipkart engineering"],
  ["Ananya Iyer", "Chennai", "33", ["careers", "hr"], ["students", "early-professionals"], 63400, "Career coach · 10k+ resumes reviewed"],
  ["Rohan Gupta", "Gurugram", "06", ["sales", "startups"], ["founders", "mid-managers"], 28700, "B2B sales playbooks for Indian SaaS"],
  ["Meera Nair", "Kochi", "32", ["design", "product"], ["developers", "mid-managers"], 19800, "Product designer · design systems"],
  ["Vikram Singh", "Jaipur", "08", ["finance"], ["investors", "early-professionals"], 210000, "SEBI-registered RA · markets explained simply"],
  ["Priya Desai", "Ahmedabad", "24", ["founders", "startups"], ["founders", "investors"], 74300, "2x founder · notes on bootstrapping"],
  ["Arjun Reddy", "Hyderabad", "36", ["tech-ai", "careers"], ["developers", "students"], 120500, "Cloud architect · free DevOps roadmaps"],
  ["Sneha Kulkarni", "Pune", "27", ["hr", "careers"], ["recruiters", "mid-managers"], 41000, "People leader · hiring & culture"],
  ["Aditya Joshi", "Pune", "27", ["product", "startups"], ["mid-managers", "founders"], 56800, "Head of Product · product sense for India"],
  ["Nisha Verma", "Noida", "09", ["marketing"], ["marketers", "early-professionals"], 33900, "Performance marketer · ₹100Cr+ spend managed"],
  ["Siddharth Bose", "Kolkata", "19", ["finance", "founders"], ["cxos", "investors"], 88200, "CFO-turned-advisor · finance for founders"],
  ["Tanvi Shah", "Mumbai", "27", ["students", "careers"], ["students"], 25400, "Final-year @ IIT B · placement diaries"],
  ["Rahul Menon", "Bengaluru", "29", ["tech-ai"], ["developers"], 172000, "Staff engineer · systems design in Hinglish"],
  ["Kavya Pillai", "Bengaluru", "29", ["design", "marketing"], ["marketers", "founders"], 15600, "Brand designer for startups"],
  ["Harsh Agarwal", "Delhi", "07", ["sales", "founders"], ["cxos", "founders"], 99000, "Founder @ SaaS · enterprise GTM"],
  ["Pooja Chatterjee", "Kolkata", "19", ["hr"], ["recruiters", "cxos"], 22100, "CHRO · future of work"],
  ["Manish Tiwari", "Lucknow", "09", ["students", "tech-ai"], ["students"], 67000, "Teaching DSA to 1L+ students"],
  ["Riya Kapoor", "Mumbai", "27", ["marketing", "startups"], ["marketers", "founders"], 45800, "Growth @ consumer startup"],
  ["Devansh Malhotra", "Gurugram", "06", ["finance", "careers"], ["early-professionals"], 37200, "CA · personal finance for salaried folks"],
  ["Fatima Sheikh", "Hyderabad", "36", ["product", "design"], ["mid-managers", "developers"], 30500, "UX researcher · research ops"],
  ["Gaurav Patil", "Mumbai", "27", ["founders", "finance"], ["founders", "investors"], 140300, "VC @ early-stage fund · term sheets decoded"],
  ["Lakshmi Narayanan", "Chennai", "33", ["tech-ai", "startups"], ["cxos", "developers"], 54000, "CTO · AI in Indian enterprises"],
  ["Zoya Khan", "Bengaluru", "29", ["careers", "students"], ["students", "early-professionals"], 81200, "Ex-recruiter @ big tech · interview prep"],
];

async function main() {
  await ensureMigrated();
  const existing = await db.execute(sql`select count(*)::int as n from users`);
  if (((existing as unknown as { rows: { n: number }[] }).rows?.[0]?.n ?? 0) > 0) { console.log("Database already seeded — run `npm run db:reset` to reseed."); return; }

  // ── taxonomy & config
  await db.insert(s.niches).values(NICHES.map(([slug, label]) => ({ slug: slug!, label: label! })));
  await db.insert(s.postTypes).values(POST_TYPES.map(([slug, label], i) => ({ slug: slug!, label: label!, sort: i })));
  await db.insert(s.tdsSections).values(TDS.map(([code, label, rateBps]) => ({ code, label, rateBps })));
  await db.insert(s.config).values([{ key: "karma", value: DEFAULT_KARMA }]);
  await db.insert(s.featureFlags).values([
    { key: "billing", description: "Plans & subscriptions (off in V1)" }, { key: "boosts", description: "Paid featured boosts (off in V1)" },
    { key: "commission", description: "Platform fee on deals (off in V1)" }, { key: "escrow", description: "Escrow payments (off in V1)" },
  ]);
  await db.insert(s.plans).values([
    { code: "brand_pro", audience: "brand", name: "Brand Pro", priceMonthly: R(9999) }, { code: "agency_pro", audience: "agency", name: "Agency Pro", priceMonthly: R(24999) },
    { code: "creator_pro", audience: "creator", name: "Creator Pro", priceMonthly: R(499) },
  ]);

  // ── users
  let refSeq = 0;
  const withCheck = (g14: string) => g14 + gstinCheckDigit(g14);
  const mkUser = async (email: string, name: string, role: (typeof s.userRole.enumValues)[number], isAdmin = false) =>
    (await db.insert(s.users).values({ email, name, role, isAdmin, passwordHash: PW, consentAt: ago(60), emailVerifiedAt: ago(59), referralCode: `CDDEMO${String(++refSeq).padStart(2, "0")}`, createdAt: ago(60 + Math.floor(rand() * 60)) }).returning())[0]!;

  const admin = await mkUser("admin@demo.in", "Platform Admin", "admin", true);
  void admin;

  // ── brands
  const mkBrandOrg = async (email: string, owner: string, name: string, legal: string, gstin: string, industry: string, address: string) => {
    const u = await mkUser(email, owner, "brand");
    const [o] = await db.insert(s.orgs).values({ kind: "brand", name, slug: name.toLowerCase().replace(/\W+/g, "-"), verified: true }).returning();
    await db.insert(s.orgMembers).values({ orgId: o!.id, userId: u.id, seatRole: "owner" });
    const [b] = await db.insert(s.brands).values({ orgId: o!.id, legalName: legal, displayName: name, gstinEnc: encrypt(gstin), stateCode: gstin.slice(0, 2), billingAddress: address, website: `https://${name.toLowerCase().replace(/\W+/g, "")}.example.in`, industry, verified: true }).returning();
    return { u, o: o!, b: b! };
  };
  const paisa = await mkBrandOrg("brand@demo.in", "Neha Arora", "PaisaPlus", "PaisaPlus Fintech Private Limited", "29AAHCP1234K1Z9", "Fintech", "4th Floor, Prestige Tech Park, Outer Ring Road, Bengaluru 560103");
  const kite = await mkBrandOrg("brand2@demo.in", "Sameer Khanna", "Kitebyte Cloud", "Kitebyte Technologies Private Limited", "27AAJCK5678L1ZQ", "SaaS / Cloud", "Unit 702, Bandra Kurla Complex, Mumbai 400051");
  const hire = await mkBrandOrg("brand3@demo.in", "Ritu Saxena", "TalentBridge", "TalentBridge HR Solutions LLP", "07AAQFT9012M1ZK", "HR Tech", "B-12, Connaught Place, New Delhi 110001");
  // extra seats on PaisaPlus
  const pManager = await mkUser("brand.manager@demo.in", "Karan Bedi", "brand");
  const pViewer = await mkUser("brand.viewer@demo.in", "Ops Viewer", "brand");
  await db.insert(s.orgMembers).values([{ orgId: paisa.o.id, userId: pManager.id, seatRole: "manager" }, { orgId: paisa.o.id, userId: pViewer.id, seatRole: "viewer" }]);

  // ── agency + 2 clients
  const agencyUser = await mkUser("agency@demo.in", "Tara Menon", "agency");
  const [agency] = await db.insert(s.orgs).values({ kind: "agency", name: "Spark & Co Influence", slug: "spark-co", verified: true }).returning();
  await db.insert(s.orgMembers).values({ orgId: agency!.id, userId: agencyUser.id, seatRole: "owner" });
  const [zest] = await db.insert(s.brands).values({ orgId: agency!.id, legalName: "Zestly Wellness Private Limited", displayName: "Zestly Skincare", gstinEnc: encrypt("27AACCZ3456N1ZQ"), stateCode: "27", billingAddress: "Lower Parel, Mumbai 400013", industry: "D2C / Beauty", verified: true, shareToken: "demo-zestly-report" }).returning();
  const [learn] = await db.insert(s.brands).values({ orgId: agency!.id, legalName: "LearnLoop Edtech Private Limited", displayName: "LearnLoop", gstinEnc: encrypt("29AADCL7890P1ZH"), stateCode: "29", billingAddress: "HSR Layout, Bengaluru 560102", industry: "Edtech", verified: false }).returning();
  const clientViewer = await mkUser("client@demo.in", "Zestly Marketing Head", "brand");
  await db.insert(s.brandViewers).values({ brandId: zest!.id, userId: clientViewer.id });

  const guide = (brandId: string, g: Partial<typeof s.brandGuidelines.$inferInsert>) => db.insert(s.brandGuidelines).values({ brandId, ...g });
  await guide(paisa.b.id, { tone: "Plain-spoken, trustworthy, zero jargon. Talk like a smart friend, not a bank.", dos: ["Explain one concrete use case", "Mention RBI-regulated partner bank"], donts: ["Promise returns", "Use the word 'guaranteed'"], mandatoryHashtags: ["#PaisaPlus", "#UPIAutopay"], mandatoryMentions: ["@PaisaPlus"], mandatoryLinks: ["https://paisaplus.example.in/autopay"], bannedWords: ["guaranteed", "risk-free", "jackpot"], competitors: ["PayNow", "QuickPay"], disclosureRequired: true });
  await guide(kite.b.id, { tone: "Technical but friendly; show, don't tell.", dos: ["Show a real architecture or code snippet"], donts: ["Bash other clouds"], mandatoryHashtags: ["#Kitebyte"], mandatoryMentions: ["@KitebyteCloud"], mandatoryLinks: ["https://kitebyte.example.in/free-tier"], bannedWords: ["cheapest"], competitors: ["NimbusCloud"], disclosureRequired: true });
  await guide(hire.b.id, { tone: "Encouraging, inclusive, student-first.", mandatoryHashtags: ["#TalentBridgeCampus"], mandatoryMentions: ["@TalentBridge"], bannedWords: ["guaranteed job"], competitors: [], disclosureRequired: true });
  await guide(zest!.id, { tone: "Warm, honest, ingredient-led. No miracle claims.", mandatoryHashtags: ["#ZestlySkin"], mandatoryMentions: ["@Zestly"], bannedWords: ["miracle", "whitening", "fair"], competitors: ["GlowCo"], disclosureRequired: true });
  await guide(learn!.id, { tone: "Optimistic, practical upskilling.", mandatoryHashtags: ["#LearnLoop"], mandatoryMentions: ["@LearnLoop"], disclosureRequired: true });

  // ── creators
  const creatorRows: (typeof s.creators.$inferSelect)[] = [];
  for (let i = 0; i < CREATORS.length; i++) {
    const [name, city, st, niches, aud, followers, headline] = CREATORS[i]!;
    const email = i === 0 ? "creator@demo.in" : `creator${i + 1}@demo.in`;
    const u = await mkUser(email, name, "creator");
    const slug = name.toLowerCase().replace(/\s+/g, "-");
    const gst = followers > 60000;
    const [c] = await db.insert(s.creators).values({
      userId: u.id, slug, linkedinUrl: `https://www.linkedin.com/in/${slug}-demo`, name, headline, city, stateCode: st, languages: i % 3 === 0 ? ["English", "Hindi"] : ["English"],
      niches, audienceTypes: aud, followers, verified: i % 4 !== 3,
      bio: `I write about ${niches.join(" and ")} for ${Math.round(followers / 1000)}k followers on LinkedIn. ${headline}.`,
      positioning: `Brands reach ${aud.join(" and ")} through practical, first-person posts.`,
      panEnc: encrypt(`ABCDE${String(1000 + i).padStart(4, "0")}F`), gstinEnc: gst ? encrypt(withCheck(`${st}ABCDE${String(1000 + i).padStart(4, "0")}F1Z`)) : null,
      bankEnc: encrypt(JSON.stringify({ accountName: name, accountNumber: `5010${String(10000000 + i * 7919)}`, ifsc: "HDFC0001234", bankName: "HDFC Bank" })),
      upiEnc: encrypt(`${slug.split("-")[0]}@okhdfcbank`), createdAt: ago(80 - i),
    }).returning();
    creatorRows.push(c!);
    // rate card scales with followers
    const base = Math.max(3000, Math.round((followers * 0.22) / 500) * 500);
    const mult: Record<string, number> = { "text-post": 1, "single-image": 1.1, carousel: 1.5, "native-video": 2.2, poll: 0.8, "newsletter-article": 1.8, "live-event": 3, "repost-commentary": 0.6, "comment-mention": 0.3, "profile-banner": 2 };
    await db.insert(s.rateCards).values(Object.entries(mult).filter(([k]) => k !== "live-event" || followers > 80000).map(([postType, m]) => ({ creatorId: c!.id, postType, price: R(Math.round((base * m * (0.85 + rand() * 0.3)) / 500) * 500), pricing: (rand() > 0.5 ? "starting_at" : "fixed") as "fixed" })));
    await db.insert(s.rateCardSettings).values({ creatorId: c!.id, openToBarter: i % 5 === 0, minDeal: R(base), retainerDiscounts: { "3": 5, "6": 10, "12": 15 }, addons: { usageRightsPerMonth: R(base * 0.3), exclusivityPerWeek: R(base * 0.2), tlaPermission: R(base * 0.5), linkInComment: R(500), extraRevision: R(1500), rushPct: 25 } });
    // insights: older self-reported + newer export/screenshot
    const imp = Math.round(followers * (0.12 + rand() * 0.2));
    const er = Math.round((2 + rand() * 4) * 10) / 10;
    const demo = { seniority: { Senior: 30 + Math.round(rand() * 10), Entry: 20 + Math.round(rand() * 10), CXO: 5 + Math.round(rand() * 8), Manager: 15 }, industry: { "Software Development": 25, "Financial Services": 12, "IT Services": 15, Education: 8 }, geography: { [city]: 22, Bengaluru: 15, Mumbai: 12, Delhi: 10 } };
    await db.insert(s.insightSnapshots).values([
      { creatorId: c!.id, source: "self", trustLevel: "low", capturedAt: ago(70), followers: Math.round(followers * 0.93), avgImpressions: Math.round(imp * 0.9), engagementRate: er, postsPerWeek: 3 },
      { creatorId: c!.id, source: i % 3 === 0 ? "export" : i % 3 === 1 ? "screenshot" : "self", trustLevel: i % 3 === 0 ? "high" : i % 3 === 1 ? "medium" : "low", capturedAt: ago(10 + i), followers, avgImpressions: imp, engagementRate: er, postsPerWeek: 2 + (i % 4), topFormats: ["carousel", "text-post"], demographics: demo },
    ]);
    await db.insert(s.portfolioPosts).values([
      { creatorId: c!.id, kind: "organic", title: `My ${niches[0]} playbook thread`, url: `https://www.linkedin.com/feed/update/urn:li:activity:${7200000000000000000n + BigInt(i * 2)}`, impressions: imp * 3, engagements: Math.round(imp * 3 * er / 100) },
      { creatorId: c!.id, kind: "organic", title: "Lessons from 100 posts", url: `https://www.linkedin.com/feed/update/urn:li:activity:${7200000000000000001n + BigInt(i * 2)}`, impressions: imp * 2, engagements: Math.round(imp * 2 * er / 100) },
      ...(i % 2 === 0 ? [{ creatorId: c!.id, kind: "collab" as const, title: "Sponsored explainer carousel", brandName: pick(["Groww-like Co", "CredStack", "NoteNest", "Brewbay"]), url: `https://www.linkedin.com/feed/update/urn:li:activity:${7210000000000000000n + BigInt(i)}`, impressions: imp * 2, engagements: Math.round(imp * 2 * er / 100) }] : []),
    ]);
  }
  const C = creatorRows;
  // verified insight badges for 3 creators
  for (const idx of [0, 2, 6]) await db.insert(s.insightBadges).values({ creatorId: C[idx]!.id, grantedBy: admin.id, grantedAt: ago(5), expiresAt: ahead(85) });
  await db.update(s.insightSnapshots).set({ trustLevel: "verified" }).where(sql`${s.insightSnapshots.creatorId} in (${sql.join([0, 2, 6].map((i) => sql`${C[i]!.id}`), sql`, `)}) and ${s.insightSnapshots.capturedAt} > now() - interval '40 days'`);
  // an inconsistent screenshot snapshot flagged for admin
  await db.insert(s.insightSnapshots).values({ creatorId: C[11]!.id, source: "screenshot", trustLevel: "medium", capturedAt: ago(1), followers: 98000, avgImpressions: 60000, engagementRate: 11.5, flags: ["followers_jump_189pct", "editing_suspected"], confirmed: true });

  // ── talent manager with 4 creators (+1 pending)
  const mgr = await mkUser("manager@demo.in", "Dev Raghavan", "manager");
  await db.insert(s.managerLinks).values([9, 10, 11, 12].map((i) => ({ managerUserId: mgr.id, creatorId: C[i]!.id, status: "accepted" as const, commissionPct: 15 + (i % 2) * 5 })));
  await db.insert(s.managerLinks).values({ managerUserId: mgr.id, creatorId: C[13]!.id, status: "pending", commissionPct: 15 });

  // ── campaigns
  const brief = (b: Partial<s.Brief>): s.Brief => ({ keyMessages: [], cta: "", links: [], hashtags: [], mentions: [], dos: [], donts: [], disclosure: "#ad", ...b });
  const mkCampaign = async (v: Partial<typeof s.campaigns.$inferInsert> & { brandId: string; createdBy: string; title: string; objective: string }) =>
    (await db.insert(s.campaigns).values({ status: "open", publishedAt: ago(20), applicationClose: ahead(10), draftDue: ahead(14), liveStart: ahead(18), liveEnd: ahead(30), ...v }).returning())[0]!;

  const k1 = await mkCampaign({ brandId: paisa.b.id, createdBy: paisa.u.id, title: "UPI Autopay launch — explain it like a friend", objective: "launch", description: "Help salaried Indians understand how UPI Autopay can automate SIPs and bills safely.", niches: ["finance", "careers"], creatorCount: 6, budgetMin: R(15000), budgetMax: R(40000), budgetTotal: R(200000), postTypes: ["carousel", "text-post"], deliverables: [{ postType: "carousel", qty: 1 }, { postType: "text-post", qty: 1 }], usageRights: "3 months organic reshare", exclusivity: "No competing fintech for 30 days", paymentTerms: "50% advance on lock, 50% on live (net 15)", brief: brief({ keyMessages: ["Set up Autopay in under 2 minutes", "Cancel anytime from the app", "Backed by an RBI-regulated partner bank"], cta: "Try Autopay — link in first comment", links: ["https://paisaplus.example.in/autopay"], hashtags: ["#PaisaPlus", "#UPIAutopay"], mentions: ["@PaisaPlus"], dos: ["Share a personal use case"], donts: ["Promise returns"] }), visibility: "both", featured: true, publishedAt: ago(4) });
  const k2 = await mkCampaign({ brandId: kite.b.id, createdBy: kite.u.id, title: "Ship your first AI app on Kitebyte", objective: "awareness", description: "Show developers how to deploy an LLM app on Kitebyte's free tier.", niches: ["tech-ai", "startups"], creatorCount: 5, budgetMin: R(25000), budgetMax: R(80000), budgetTotal: R(300000), postTypes: ["carousel", "native-video"], deliverables: [{ postType: "native-video", qty: 1 }], usageRights: "6 months incl. paid amplification", exclusivity: "No cloud competitors for 14 days", paymentTerms: "Net 30 after invoice", brief: brief({ keyMessages: ["Free tier includes GPU minutes", "Deploy in one command"], cta: "Start free at the link", links: ["https://kitebyte.example.in/free-tier"], hashtags: ["#Kitebyte"], mentions: ["@KitebyteCloud"] }), publishedAt: ago(25), applicationClose: ago(12), draftDue: ago(3), liveStart: ago(1), liveEnd: ahead(10) });
  const k3 = await mkCampaign({ brandId: hire.b.id, createdBy: hire.u.id, title: "Campus Hiring Drive 2027", objective: "hiring", description: "Spread the word about TalentBridge's campus hiring drive for final-year students.", niches: ["careers", "students", "hr"], creatorCount: 4, budgetMin: R(8000), budgetMax: R(25000), budgetTotal: R(80000), postTypes: ["text-post", "poll"], deliverables: [{ postType: "text-post", qty: 2 }], paymentTerms: "100% net 15 after invoice", brief: brief({ keyMessages: ["Applications close 31 Jan", "Open to all streams"], cta: "Register via the link", links: ["https://talentbridge.example.in/campus"], hashtags: ["#TalentBridgeCampus"], mentions: ["@TalentBridge"] }), publishedAt: ago(45), applicationClose: ago(35), draftDue: ago(28), liveStart: ago(22), liveEnd: ago(15), status: "closed" });
  const k4 = await mkCampaign({ brandId: zest!.id, createdBy: agencyUser.id, title: "Founders' 5-minute skincare", objective: "awareness", description: "Busy founders share their no-fuss routine with Zestly's sunscreen.", niches: ["founders", "startups"], creatorCount: 3, budgetMin: R(20000), budgetMax: R(60000), postTypes: ["single-image", "text-post"], deliverables: [{ postType: "single-image", qty: 1 }], paymentTerms: "Net 30 after invoice", brief: brief({ keyMessages: ["SPF 50, no white cast", "Made in India"], cta: "Use code FOUNDER20", hashtags: ["#ZestlySkin"], mentions: ["@Zestly"] }), publishedAt: ago(70), applicationClose: ago(60), status: "closed" });
  const k5 = await mkCampaign({ brandId: learn!.id, createdBy: agencyUser.id, title: "Upskilling Month — AI for every job", objective: "lead_gen", description: "Drive sign-ups for LearnLoop's free AI-for-work course.", niches: ["careers", "tech-ai", "students"], creatorCount: 8, budgetMin: R(10000), budgetMax: R(30000), postTypes: ["carousel", "newsletter-article"], deliverables: [{ postType: "carousel", qty: 1 }], paymentTerms: "Net 15 after invoice", brief: brief({ keyMessages: ["Free 2-week course", "Certificate on completion"], cta: "Enrol free via link", hashtags: ["#LearnLoop"], mentions: ["@LearnLoop"] }), publishedAt: ago(90), status: "open" });
  const k6 = await mkCampaign({ brandId: paisa.b.id, createdBy: pManager.id, title: "Year-end tax-saving investing series", objective: "awareness", description: "Invite-only series on ELSS and tax planning before 31 March.", niches: ["finance"], creatorCount: 3, budgetMin: R(30000), budgetMax: R(90000), postTypes: ["newsletter-article", "carousel"], deliverables: [{ postType: "newsletter-article", qty: 1 }, { postType: "carousel", qty: 2 }], paymentTerms: "50% advance, 50% on live", visibility: "invite", publishedAt: ago(2), brief: brief({ keyMessages: ["Plan early, not in March"], cta: "Download the tax planner", hashtags: ["#PaisaPlus"], mentions: ["@PaisaPlus"] }) });
  // a draft campaign (not yet published)
  await mkCampaign({ brandId: kite.b.id, createdBy: kite.u.id, title: "Kitebyte Dev Summit co-hosts", objective: "event", niches: ["tech-ai"], creatorCount: 2, postTypes: ["live-event"], status: "draft", publishedAt: null, visibility: "invite" });

  const rates = async (cid: string) => Object.fromEntries((await db.select().from(s.rateCards).where(sql`${s.rateCards.creatorId} = ${cid}`)).map((r) => [r.postType, r.price]));
  const brandUserOf: Record<string, string> = { [paisa.b.id]: paisa.u.id, [kite.b.id]: kite.u.id, [hire.b.id]: hire.u.id, [zest!.id]: agencyUser.id, [learn!.id]: agencyUser.id };

  /** Creates a deal at `stage` with all the records that stage implies. */
  async function mkDeal(k: typeof k1, c: typeof C[number], stage: Stage, opts: { daysAgo?: number; cancelReason?: string; prev?: Stage } = {}) {
    const r = await rates(c.id);
    const delivs = k.deliverables.map((d) => ({ postType: d.postType, qty: d.qty, price: r[d.postType] ?? R(10000) }));
    const total = delivs.reduce((a, d) => a + d.qty * d.price, 0);
    const brandUser = brandUserOf[k.brandId]!;
    const reached = (s2: Stage) => {
      const path = stage === "disputed" || stage === "cancelled" ? (opts.prev ?? "drafting") : stage;
      return MAIN_PATH.indexOf(path as Stage) >= MAIN_PATH.indexOf(s2);
    };
    const t0 = opts.daysAgo ?? 20;
    const [d] = await db.insert(s.deals).values({ campaignId: k.id, creatorId: c.id, stage, prevStage: opts.prev ?? null, stageChangedAt: ago(Math.max(0, t0 - 10)), matchScore: 60 + Math.floor(rand() * 35), matchReason: "Strong niche fit; rates within budget.", pitch: stage === "invited" ? null : `Hi team — ${c.niches[0]} is exactly what my audience asks about. I'd do a first-person carousel with a clear CTA.`, proposedPrice: total, agreedAmount: reached("deal_locked") ? total : null, revisionRounds: 2, revisionsUsed: stage === "changes_requested" ? 1 : 0, goLiveAt: reached("live") ? ago(Math.max(1, t0 - 12)) : reached("approved") ? ahead(3) : null, cancelReason: opts.cancelReason ?? null, createdAt: ago(t0) }).returning();
    const deal = d!;
    const acts: (typeof s.activities.$inferInsert)[] = [{ dealId: deal.id, actorUserId: stage === "invited" ? brandUser : c.userId, type: stage === "invited" ? "invited" : "applied", toStage: stage === "invited" ? "invited" : "applied", createdAt: ago(t0) }];
    const path = MAIN_PATH.slice(2, MAIN_PATH.indexOf((stage === "disputed" || stage === "cancelled" ? opts.prev ?? "drafting" : stage) as Stage) + 1);
    path.forEach((st, i) => acts.push({ dealId: deal.id, actorUserId: ["shortlisted", "approved", "live_verified", "paid_marked", "changes_requested"].includes(st) ? brandUser : c.userId, type: "transition", toStage: st, createdAt: ago(t0 - (i + 1) * 0.7) }));
    if (stage === "disputed" || stage === "cancelled") acts.push({ dealId: deal.id, actorUserId: brandUser, type: "transition", toStage: stage, note: opts.cancelReason ?? "Payment disagreement", createdAt: ago(1) });
    if (acts.length) await db.insert(s.activities).values(acts);

    if (reached("negotiating") || stage === "negotiating") {
      const o1 = (await db.insert(s.offers).values({ dealId: deal.id, version: 1, authorSide: "brand", authorUserId: brandUser, deliverables: delivs.map((x) => ({ ...x, price: Math.round(x.price * 0.8) })), total: Math.round(total * 0.8), timeline: "Draft in 5 days, live within the go-live window", revisionRounds: 1, usageRights: k.usageRights, exclusivity: k.exclusivity, milestones: [{ label: "Advance", pct: 50, due: "on lock" }, { label: "On live", pct: 50, due: "net 15 after live" }], status: "superseded", createdAt: ago(t0 - 2) }).returning())[0]!;
      const o2 = (await db.insert(s.offers).values({ dealId: deal.id, version: 2, authorSide: "creator", authorUserId: c.userId, deliverables: delivs, total, timeline: "Draft in 5 days, live within the go-live window", revisionRounds: 2, usageRights: k.usageRights, exclusivity: k.exclusivity, tlaPermission: true, milestones: [{ label: "Advance", pct: 50, due: "on lock" }, { label: "On live", pct: 50, due: "net 15 after live" }], status: reached("deal_locked") ? "accepted" : "open", note: "Countering at my rate card; happy to allow Thought Leader Ads.", createdAt: ago(t0 - 3) }).returning())[0]!;
      await db.insert(s.messages).values([
        { dealId: deal.id, channel: "negotiation", authorUserId: brandUser, body: "Hi! Loved your pitch. Sharing an offer.", offerId: o1.id, createdAt: ago(t0 - 2) },
        { dealId: deal.id, channel: "negotiation", authorUserId: c.userId, body: "Thanks! Countered at my usual rate with TLA permission included.", offerId: o2.id, createdAt: ago(t0 - 3) },
      ]);
      if (reached("deal_locked")) {
        await db.insert(s.agreements).values({ dealId: deal.id, offerId: o2.id, brandAgreedAt: ago(t0 - 4), brandAgreedIp: "103.21.58.10", brandAgreedBy: brandUser, creatorAgreedAt: ago(t0 - 4), creatorAgreedIp: "49.36.12.4", creatorAgreedBy: c.userId, lockedAt: ago(t0 - 4) });
        await db.insert(s.auditLog).values({ actorUserId: c.userId, action: "deal.lock", entity: "deal", entityId: deal.id, data: { total }, createdAt: ago(t0 - 4) });
        await db.insert(s.payments).values([{ dealId: deal.id, milestone: "Advance (50%)", amount: Math.round(total / 2), dueDate: ago(t0 - 4), status: reached("paid_marked") ? "receipt_confirmed" : "marked_paid", utr: "UTR" + (400000000000 + Math.floor(rand() * 1e9)), markedPaidAt: ago(t0 - 3), confirmedAt: reached("paid_marked") ? ago(t0 - 2) : null }]);
      }
    }
    if (reached("draft_submitted") || stage === "changes_requested") {
      const g = await db.query.brandGuidelines.findFirst({ where: sql`${s.brandGuidelines.brandId} = ${k.brandId}` });
      const good = `#ad Here's how I set this up in 2 minutes. ${k.brief.keyMessages.join(". ")}. ${k.brief.cta}. ${[...k.brief.hashtags, ...k.brief.mentions].join(" ")} ${k.brief.links.join(" ")}`;
      const bad = `Honestly the best thing I've tried — guaranteed results! ${k.brief.hashtags[0] ?? ""}`;
      await db.insert(s.drafts).values({ dealId: deal.id, version: 1, caption: stage === "draft_submitted" ? good : bad, status: stage === "draft_submitted" ? "submitted" : "changes_requested", submittedBy: c.userId, aiCheck: { source: "heuristic", summary: stage === "draft_submitted" ? "All checks passed" : "Disclosure, mention and CTA missing; banned word found", items: stage === "draft_submitted" ? [{ key: "disclosure", label: "Ad disclosure (ASCI)", pass: true, detail: "Disclosure label present" }] : [{ key: "disclosure", label: "Ad disclosure (ASCI)", pass: false, detail: "No disclosure label found", fix: "Add #ad near the start" }, { key: "banned", label: "No banned words", pass: !(g?.bannedWords ?? []).length, detail: "Found: guaranteed", fix: "Remove guaranteed" }] }, createdAt: ago(t0 - 6) });
      if (stage === "changes_requested") await db.insert(s.draftComments).values({ draftId: (await db.query.drafts.findFirst({ where: sql`${s.drafts.dealId} = ${deal.id}` }))!.id, userId: brandUser, quote: "guaranteed results", body: "We can't say guaranteed — please rephrase and add #ad." });
      if (reached("approved")) await db.insert(s.drafts).values({ dealId: deal.id, version: 2, caption: good, status: "approved", submittedBy: c.userId, aiCheck: { source: "heuristic", summary: "All checks passed", items: [] }, createdAt: ago(t0 - 7) });
    }
    if (reached("live")) {
      await db.insert(s.livePosts).values({ dealId: deal.id, url: `https://www.linkedin.com/feed/update/urn:li:activity:${7300000000000000000n + BigInt(Math.floor(rand() * 1e9))}`, liveCaption: "", verifiedAt: reached("live_verified") ? ago(t0 - 11) : null, diffFlags: [] });
    }
    if (reached("performance_reported")) {
      const base = Math.round(c.followers * (0.3 + rand() * 0.4));
      await db.insert(s.performanceReports).values([
        { dealId: deal.id, day: 3, impressions: base, reactions: Math.round(base * 0.025), comments: Math.round(base * 0.004), reposts: Math.round(base * 0.002), clicks: Math.round(base * 0.006) },
        { dealId: deal.id, day: 7, impressions: Math.round(base * 1.4), reactions: Math.round(base * 0.034), comments: Math.round(base * 0.006), reposts: Math.round(base * 0.003), clicks: Math.round(base * 0.009) },
      ]);
    }
    if (reached("invoice_raised")) {
      const brand = (await db.query.brands.findFirst({ where: sql`${s.brands.id} = ${k.brandId}` }))!;
      const gstReg = !!c.gstinEnc;
      const invDate = ago(Math.max(1, t0 - 13));
      const pos = brand.stateCode ?? "29";
      const lineItems = delivs.map((x) => ({ description: `${k.title} — ${x.postType.replace(/-/g, " ")}`, qty: x.qty, rate: x.price, amount: x.qty * x.price }));
      const tax = computeInvoiceTax({ lineItems, gstRegistered: gstReg, gstRateBps: 1800, creatorState: c.stateCode ?? "29", placeOfSupply: pos, tdsRateBps: 0 });
      const fy = financialYear(invDate);
      const prefix = c.name.split(" ").map((p) => p[0]).join("").toUpperCase();
      const cnt = await db.query.invoiceCounters.findFirst({ where: sql`${s.invoiceCounters.creatorId} = ${c.id} and ${s.invoiceCounters.fy} = ${fy}` });
      const seq = cnt?.next ?? 1;
      await db.insert(s.invoiceCounters).values({ creatorId: c.id, fy, next: seq + 1 }).onConflictDoUpdate({ target: [s.invoiceCounters.creatorId, s.invoiceCounters.fy], set: { next: seq + 1 } });
      const dueDate = stage === "payment_due" ? ago(9) : ahead(15);
      const [inv] = await db.insert(s.invoices).values({ dealId: deal.id, creatorId: c.id, brandId: brand.id, number: invoiceNumber(prefix, fy, seq), invoiceDate: invDate, dueDate, placeOfSupply: pos, creatorState: c.stateCode ?? "29", gstRegistered: gstReg, gstRateBps: gstReg ? 1800 : 0, subtotal: tax.subtotal, cgst: tax.cgst, sgst: tax.sgst, igst: tax.igst, total: tax.total, tdsSection: null, tdsRateBps: 0, tdsAmount: tax.tdsAmount, netReceivable: tax.netReceivable, lineItems, billTo: { legalName: brand.legalName, address: brand.billingAddress ?? "", gstin: "on file", stateCode: pos }, sentAt: invDate, notes: gstReg ? "" : "Supplier not registered under GST." }).returning();
      await db.insert(s.auditLog).values({ actorUserId: c.userId, action: "invoice.create", entity: "invoice", entityId: inv!.id, data: { number: inv!.number, total: tax.total } });
      const remaining = tax.netReceivable - Math.round(total / 2);
      const st = stage === "payment_due" ? "overdue" : stage === "invoice_raised" ? "not_due" : reached("receipt_confirmed") ? "receipt_confirmed" : "marked_paid";
      await db.insert(s.payments).values({ dealId: deal.id, invoiceId: inv!.id, milestone: "Balance on invoice", amount: Math.max(remaining, 0), dueDate, status: st as "due", utr: reached("paid_marked") ? "UTR" + (500000000000 + Math.floor(rand() * 1e9)) : null, markedPaidAt: reached("paid_marked") ? ago(2) : null, confirmedAt: reached("receipt_confirmed") ? ago(1) : null, remindersSent: stage === "payment_due" ? ["due", "+7"] : [] });
      if (stage === "payment_due") await db.insert(s.notifications).values({ userId: brandUser, type: "payment_overdue", title: `Payment overdue: ${inv!.number}`, body: `${c.name} · ${k.title}`, link: `/deals/${deal.id}` });
    }
    if (reached("rated")) {
      await db.insert(s.ratings).values([
        { dealId: deal.id, raterSide: "brand", raterUserId: brandUser, scores: { quality: 5, timeliness: 4, communication: 5 }, comment: `${c.name.split(" ")[0]} nailed the brief and the post outperformed our paid creative.` },
        { dealId: deal.id, raterSide: "creator", raterUserId: c.userId, scores: { briefClarity: 5, feedbackSpeed: 4, paidOnTime: 5 }, comment: "Clear brief and paid on time." },
      ]);
    }
    return deal;
  }

  // Campaign 1 (PaisaPlus launch): applied ×3, shortlisted, negotiating (creator@demo), locked
  await mkDeal(k1, C[0]!, "negotiating", { daysAgo: 4 });
  await mkDeal(k1, C[6]!, "deal_locked", { daysAgo: 6 });
  await mkDeal(k1, C[20]!, "shortlisted", { daysAgo: 3 });
  for (const i of [12, 3, 13]) await mkDeal(k1, C[i]!, "applied", { daysAgo: 2 });
  // Campaign 2 (Kitebyte): drafting, draft_submitted (creator@demo is in k3/k4/k5), changes_requested, approved, live
  await mkDeal(k2, C[2]!, "draft_submitted", { daysAgo: 15 });
  await mkDeal(k2, C[14]!, "changes_requested", { daysAgo: 15 });
  await mkDeal(k2, C[8]!, "approved", { daysAgo: 16 });
  await mkDeal(k2, C[23]!, "live", { daysAgo: 18 });
  await mkDeal(k2, C[10]!, "drafting", { daysAgo: 14 });
  // Campaign 3 (TalentBridge): live_verified, performance_reported, invoice_raised (creator@demo)
  await mkDeal(k3, C[3]!, "live_verified", { daysAgo: 30 });
  await mkDeal(k3, C[24]!, "performance_reported", { daysAgo: 30 });
  await mkDeal(k3, C[0]!, "invoice_raised", { daysAgo: 32 });
  await mkDeal(k3, C[9]!, "rejected", { daysAgo: 40 });
  // Campaign 4 (Zestly, agency): payment_due (overdue), paid_marked, receipt_confirmed, disputed
  await mkDeal(k4, C[0]!, "payment_due", { daysAgo: 55 });
  await mkDeal(k4, C[7]!, "paid_marked", { daysAgo: 55 });
  await mkDeal(k4, C[16]!, "receipt_confirmed", { daysAgo: 58 });
  await mkDeal(k4, C[19]!, "disputed", { daysAgo: 50, prev: "payment_due" });
  // Campaign 5 (LearnLoop, agency): closed + rated, cancelled, applied
  await mkDeal(k5, C[0]!, "rated", { daysAgo: 80 });
  await mkDeal(k5, C[18]!, "rated", { daysAgo: 82 });
  await mkDeal(k5, C[8]!, "closed", { daysAgo: 78 });
  await mkDeal(k5, C[21]!, "cancelled", { daysAgo: 60, prev: "drafting", cancelReason: "Creator unavailable due to medical leave" });
  await mkDeal(k5, C[11]!, "applied", { daysAgo: 1 });
  // Campaign 6 (PaisaPlus invite-only): invited
  for (const i of [6, 12, 22]) await mkDeal(k6, C[i]!, "invited", { daysAgo: 1 });
  await db.insert(s.disputes).values({ kind: "payment", dealId: (await db.query.deals.findFirst({ where: sql`${s.deals.creatorId} = ${C[19]!.id} and ${s.deals.campaignId} = ${k4.id}` }))!.id, raisedBy: C[19]!.userId, reason: "Invoice overdue by 20 days; brand says post went live late." });

  // Off-platform deals for creator@demo
  await db.insert(s.offplatformDeals).values([
    { creatorId: C[0]!.id, brandName: "Brewbay Coffee (via DM)", description: "1 single-image post", amount: R(12000), tdsAmount: 0, goLiveAt: ago(40), dueDate: ago(25), paidAt: ago(20) },
    { creatorId: C[0]!.id, brandName: "NoteNest app (via email)", description: "Carousel + comment", amount: R(18000), tdsAmount: 0, goLiveAt: ago(10), dueDate: ahead(5) },
  ]);

  // Ratings → brand pays-on-time + creator averages
  await db.execute(sql`update creators c set rating_avg = sub.avg, rating_count = sub.n from (select d.creator_id, avg(((r.scores->>'quality')::float + (r.scores->>'timeliness')::float + (r.scores->>'communication')::float)/3) avg, count(*)::int n from ratings r join campaign_creators d on d.id = r.deal_id where r.rater_side = 'brand' group by d.creator_id) sub where c.id = sub.creator_id`);
  await db.execute(sql`update brands b set pays_on_time_score = sub.avg from (select k.brand_id, avg((r.scores->>'paidOnTime')::float) avg from ratings r join campaign_creators d on d.id = r.deal_id join campaigns k on k.id = d.campaign_id where r.rater_side = 'creator' group by k.brand_id) sub where b.id = sub.brand_id`);

  // ── Karma: posts, engagements, ledger
  const ledger: (typeof s.karmaLedger.$inferInsert)[] = C.map((c) => ({ creatorId: c.id, delta: DEFAULT_KARMA.signupGrant, reason: "signup" as const, createdAt: c.createdAt }));
  const comments = [
    "This breakdown of autopay mandates is the clearest I've read — especially the part about cancelling from the app without calling the bank.",
    "Really useful framing for first-time investors. The point about automating SIPs on salary day matches what I've seen work with my team.",
    "Great example of showing the actual architecture instead of marketing slides. The one-command deploy demo sold it for me honestly.",
    "Love that you covered the student angle here — most campus hiring posts forget non-CS streams entirely, and this one does not.",
    "Sharing with my founder friends; the five-minute routine plus the no white cast point is exactly the kind of practical advice people need.",
  ];
  const posts: { id: string; owner: number; createdAt: Date }[] = [];
  for (const [owner, brandName, niche, d] of [[0, "PaisaPlus", "finance", 1], [2, "Kitebyte Cloud", "tech-ai", 5], [3, "TalentBridge", "careers", 9], [7, "Zestly Skincare", "founders", 12], [6, "PaisaPlus", "finance", 3], [14, "Kitebyte Cloud", "tech-ai", 2]] as const) {
    const [p] = await db.insert(s.karmaPosts).values({ creatorId: C[owner]!.id, url: `https://www.linkedin.com/feed/update/urn:li:activity:${7400000000000000000n + BigInt(owner)}`, brandName, niche, ask: "Would love thoughts on the practical angle", cost: DEFAULT_KARMA.shareCost, createdAt: ago(d) }).returning();
    posts.push({ id: p!.id, owner, createdAt: p!.createdAt });
    ledger.push({ creatorId: C[owner]!.id, delta: -DEFAULT_KARMA.shareCost, reason: "share_cost", refId: p!.id, createdAt: ago(d) });
  }
  let ci = 0;
  for (const p of posts) {
    const engagers = [1, 4, 5, 8, 9, 15, 17, 19, 21].filter((e) => e !== p.owner).slice(0, 6);
    for (const [j, e] of engagers.entries()) {
      const type = (["like", "comment", "repost"] as const)[j % 3];
      const pts = type === "like" ? 1 : type === "comment" ? 4 : 6;
      const status = p.createdAt.getTime() > now - 2 * day && j > 2 ? "pending" : j === 5 ? "flagged" : "confirmed";
      const [eng] = await db.insert(s.karmaEngagements).values({ postId: p.id, engagerId: C[e]!.id, type, proofUrl: `https://www.linkedin.com/feed/update/urn:li:activity:${7400000000000000000n + BigInt(p.owner)}?commentUrn=urn%3Ali%3Acomment%3A${j}`, commentText: type === "comment" ? comments[ci++ % comments.length] : null, status, points: status === "flagged" ? 0 : pts, flagReason: status === "flagged" ? "Comment link points to a different post" : null, reviewedAt: status === "pending" ? null : new Date(p.createdAt.getTime() + 6 * 3600_000), createdAt: new Date(p.createdAt.getTime() + (j + 1) * 3600_000), auditState: j === 1 && p.owner === 0 ? "queued" : "none" }).returning();
      if (status === "confirmed") {
        ledger.push({ creatorId: C[e]!.id, delta: pts, reason: "earn", refId: eng!.id, createdAt: eng!.createdAt });
        ledger.push({ creatorId: C[p.owner]!.id, delta: 1, reason: "confirm_bonus", refId: eng!.id, createdAt: eng!.createdAt });
      }
      if (status === "flagged") await db.insert(s.karmaFlags).values({ creatorId: C[e]!.id, engagementId: eng!.id, kind: "owner_flag", details: "Owner flagged: comment link points to a different post" });
    }
  }
  // heavy historical earners so tiers vary
  for (const [i, amt] of [[1, 520], [4, 260], [8, 980], [15, 180], [0, 160]] as const) ledger.push({ creatorId: C[i]!.id, delta: amt, reason: "earn", createdAt: ago(30) });
  await db.insert(s.karmaFlags).values({ creatorId: C[17]!.id, kind: "ring", details: `Ring suspected: ${C[17]!.name}, ${C[19]!.name}, ${C[21]!.name} engage almost only with each other` });
  await db.insert(s.karmaLedger).values(ledger);
  // recompute balances / tiers / given-received
  const sums = await db.execute(sql`select creator_id, sum(delta)::int bal, coalesce(sum(delta) filter (where delta > 0 and reason in ('earn','confirm_bonus','signup') and created_at > now() - interval '90 days'),0)::int r90 from karma_ledger group by creator_id`);
  for (const r of (sums as unknown as { rows: { creator_id: string; bal: number; r90: number }[] }).rows) {
    await db.update(s.creators).set({ karmaBalance: r.bal, karma90d: r.r90, karmaTier: tierFor(DEFAULT_KARMA, r.r90) }).where(sql`${s.creators.id} = ${r.creator_id}`);
  }
  await db.execute(sql`update creators c set karma_given = coalesce((select sum(e.points) from karma_engagements e where e.engager_id = c.id and e.status in ('confirmed','auto_confirmed')),0), karma_received = coalesce((select sum(e.points) from karma_engagements e join karma_posts p on p.id = e.post_id where p.creator_id = c.id and e.status in ('confirmed','auto_confirmed')),0)`);

  // ── notifications sample
  await db.insert(s.notifications).values([
    { userId: C[0]!.userId, type: "offer", title: "PaisaPlus sent an offer", body: "UPI Autopay launch — review the latest offer", link: "/creator/campaigns" },
    { userId: C[0]!.userId, type: "karma", title: "3 engagements to review", body: "Confirm or flag within 48h", link: "/karma/queue" },
    { userId: paisa.u.id, type: "application", title: "3 new applications", body: "UPI Autopay launch", link: `/brand/campaigns/${k1.id}` },
  ]);
  await db.insert(s.featured).values([{ kind: "campaign", refId: k1.id }, { kind: "creator", refId: C[2]!.id }]);
  await db.update(s.creators).set({ featured: true }).where(sql`${s.creators.id} = ${C[2]!.id}`);

  // ── pays-on-time scores from the seeded payment history
  const { recomputePaysOnTime } = await import("../src/server/services/money");
  for (const b of await db.select({ id: s.brands.id }).from(s.brands)) await recomputePaysOnTime(b.id);

  console.log(`Seeded: ${C.length} creators, 3 brands, 1 agency (2 clients), 7 campaigns. Login with any demo email + password demo1234.`);
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
