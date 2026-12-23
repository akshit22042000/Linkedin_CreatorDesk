/** Lists the app can't work without: niches, post types, TDS sections, default config. Safe to run again; existing rows are kept. */
import { db } from "./db/client";
import * as s from "./db/schema";
import { DEFAULT_KARMA } from "./karma/rules";

const NICHES = [["startups", "Startups"], ["product", "Product"], ["marketing", "Marketing"], ["finance", "Finance / Investing"], ["tech-ai", "Tech / AI"], ["careers", "Careers"], ["hr", "HR"], ["sales", "Sales"], ["design", "Design"], ["founders", "Founders"], ["students", "Students"]];
const POST_TYPES = [["text-post", "Text post"], ["single-image", "Single image"], ["carousel", "Carousel / document"], ["native-video", "Native video"], ["poll", "Poll"], ["newsletter-article", "Newsletter article"], ["live-event", "LinkedIn Live / event co-host"], ["repost-commentary", "Repost with commentary"], ["comment-mention", "Comment / mention"], ["profile-banner", "Profile banner / featured"]];
const TDS = [["194J-PROF", "194J – Professional services", 1000], ["194J-TECH", "194J – Technical services", 200], ["194C-IND", "194C – Contract (individual/HUF)", 100], ["194C-OTH", "194C – Contract (others)", 200], ["194R", "194R – Benefit/perquisite (barter)", 1000], ["NONE", "No TDS", 0]] as const;

export async function insertReferenceData() {
  await db.insert(s.niches).values(NICHES.map(([slug, label]) => ({ slug: slug!, label: label! }))).onConflictDoNothing();
  await db.insert(s.postTypes).values(POST_TYPES.map(([slug, label], i) => ({ slug: slug!, label: label!, sort: i }))).onConflictDoNothing();
  await db.insert(s.tdsSections).values(TDS.map(([code, label, rateBps]) => ({ code, label, rateBps }))).onConflictDoNothing();
  await db.insert(s.config).values([{ key: "karma", value: DEFAULT_KARMA }]).onConflictDoNothing();
  await db.insert(s.featureFlags).values([
    { key: "billing", description: "Plans & subscriptions (off in V1)" }, { key: "boosts", description: "Paid featured boosts (off in V1)" },
    { key: "commission", description: "Platform fee on deals (off in V1)" }, { key: "escrow", description: "Escrow payments (off in V1)" },
  ]).onConflictDoNothing();
  await db.insert(s.plans).values([
    { code: "brand_pro", audience: "brand", name: "Brand Pro", priceMonthly: 999900 }, { code: "agency_pro", audience: "agency", name: "Agency Pro", priceMonthly: 2499900 },
    { code: "creator_pro", audience: "creator", name: "Creator Pro", priceMonthly: 49900 },
  ]).onConflictDoNothing();
}
