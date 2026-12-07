import {
  pgTable, text, integer, bigint, boolean, timestamp, jsonb, real, primaryKey, index, uniqueIndex, pgEnum,
} from "drizzle-orm/pg-core";

const id = () => text("id").primaryKey().$defaultFn(() => crypto.randomUUID());
const created = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const money = (name: string) => bigint(name, { mode: "number" });
const ts = (name: string) => timestamp(name, { withTimezone: true });

// ───────────────────────── enums
export const userRole = pgEnum("user_role", ["brand", "agency", "creator", "manager", "admin"]);
export const userStatus = pgEnum("user_status", ["active", "suspended", "banned"]);
export const orgKind = pgEnum("org_kind", ["brand", "agency"]);
export const seatRole = pgEnum("seat_role", ["owner", "manager", "viewer"]);
export const stageEnum = pgEnum("deal_stage", [
  "invited", "applied", "shortlisted", "negotiating", "deal_locked", "drafting", "draft_submitted",
  "changes_requested", "approved", "scheduled", "live", "live_verified", "performance_reported",
  "invoice_raised", "payment_due", "paid_marked", "receipt_confirmed", "closed", "rated",
  "rejected", "withdrawn", "cancelled", "disputed",
]);

// ───────────────────────── identity
export const users = pgTable("users", {
  id: id(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash"),
  googleSub: text("google_sub").unique(),
  avatarUrl: text("avatar_url"),
  role: userRole("role").notNull(),
  isAdmin: boolean("is_admin").notNull().default(false),
  status: userStatus("status").notNull().default("active"),
  consentAt: ts("consent_at"),
  deletedAt: ts("deleted_at"),
  emailVerifiedAt: ts("email_verified_at"),
  linkedinSub: text("linkedin_sub").unique(),
  linkedinVerifiedAt: ts("linkedin_verified_at"),
  phone: text("phone"),
  notifPrefs: jsonb("notif_prefs").$type<NotifPrefs>().notNull().default({}),
  referralCode: text("referral_code").unique(),
  referredBy: text("referred_by"),
  createdAt: created(),
});

/** Per-category channel switches. Missing = default (email on, WhatsApp off). In-app is always on. */
export type NotifCategory = "deals" | "content" | "payments" | "karma" | "account";
export type NotifPrefs = Partial<Record<NotifCategory, { email?: boolean; whatsapp?: boolean }>>;

/** Single-use tokens for email verification and password reset (stored as sha256). */
export const authTokens = pgTable("auth_tokens", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  kind: text("kind").$type<"verify_email" | "reset_password">().notNull(),
  expiresAt: ts("expires_at").notNull(),
  usedAt: ts("used_at"),
  createdAt: created(),
}, (t) => [index("auth_tokens_user_idx").on(t.userId, t.kind)]);

/** Rate-limit buckets (DB-backed so it holds across instances). */
export const rateHits = pgTable("rate_hits", {
  id: id(),
  key: text("key").notNull(),
  createdAt: created(),
}, (t) => [index("rate_hits_key_idx").on(t.key, t.createdAt)]);

export const sessions = pgTable("sessions", {
  id: text("id").primaryKey(), // sha256 of token
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: ts("expires_at").notNull(),
  createdAt: created(),
});

export const orgs = pgTable("orgs", {
  id: id(),
  kind: orgKind("kind").notNull(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  verified: boolean("verified").notNull().default(false),
  createdAt: created(),
});

export const orgMembers = pgTable("org_members", {
  orgId: text("org_id").notNull().references(() => orgs.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  seatRole: seatRole("seat_role").notNull().default("manager"),
  createdAt: created(),
}, (t) => [primaryKey({ columns: [t.orgId, t.userId] })]);

export const brands = pgTable("brands", {
  id: id(),
  orgId: text("org_id").notNull().references(() => orgs.id, { onDelete: "cascade" }),
  legalName: text("legal_name").notNull(),
  displayName: text("display_name").notNull(),
  gstinEnc: text("gstin_enc"),
  billingAddress: text("billing_address"),
  stateCode: text("state_code"),
  logoUrl: text("logo_url"),
  website: text("website"),
  industry: text("industry"),
  verified: boolean("verified").notNull().default(false),
  shareToken: text("share_token"),
  paysOnTimeScore: real("pays_on_time_score"),
  createdAt: created(),
});

export const brandViewers = pgTable("brand_viewers", {
  brandId: text("brand_id").notNull().references(() => brands.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
}, (t) => [primaryKey({ columns: [t.brandId, t.userId] })]);

export const brandGuidelines = pgTable("brand_guidelines", {
  brandId: text("brand_id").primaryKey().references(() => brands.id, { onDelete: "cascade" }),
  tone: text("tone").notNull().default(""),
  dos: jsonb("dos").$type<string[]>().notNull().default([]),
  donts: jsonb("donts").$type<string[]>().notNull().default([]),
  mandatoryHashtags: jsonb("mandatory_hashtags").$type<string[]>().notNull().default([]),
  mandatoryMentions: jsonb("mandatory_mentions").$type<string[]>().notNull().default([]),
  mandatoryLinks: jsonb("mandatory_links").$type<string[]>().notNull().default([]),
  bannedWords: jsonb("banned_words").$type<string[]>().notNull().default([]),
  competitors: jsonb("competitors").$type<string[]>().notNull().default([]),
  disclosureRequired: boolean("disclosure_required").notNull().default(true),
  assets: jsonb("assets").$type<{ name: string; url: string }[]>().notNull().default([]),
});

// ───────────────────────── creators
export type BankDetails = { accountName: string; accountNumber: string; ifsc: string; bankName: string };
export type Demographics = {
  seniority?: Record<string, number>; industry?: Record<string, number>; geography?: Record<string, number>;
};

export const creators = pgTable("creators", {
  id: id(),
  userId: text("user_id").notNull().unique().references(() => users.id, { onDelete: "cascade" }),
  slug: text("slug").notNull().unique(),
  linkedinUrl: text("linkedin_url").notNull(),
  name: text("name").notNull(),
  photoUrl: text("photo_url"),
  headline: text("headline").notNull().default(""),
  city: text("city").notNull().default(""),
  stateCode: text("state_code"),
  languages: jsonb("languages").$type<string[]>().notNull().default([]),
  niches: jsonb("niches").$type<string[]>().notNull().default([]),
  audienceTypes: jsonb("audience_types").$type<string[]>().notNull().default([]),
  followers: integer("followers").notNull().default(0),
  bio: text("bio").notNull().default(""),
  positioning: text("positioning").notNull().default(""),
  panEnc: text("pan_enc"),
  gstinEnc: text("gstin_enc"),
  bankEnc: text("bank_enc"),
  upiEnc: text("upi_enc"),
  signatureUrl: text("signature_url"),
  verified: boolean("verified").notNull().default(false),
  featured: boolean("featured").notNull().default(false),
  available: boolean("available").notNull().default(true),
  karmaBalance: integer("karma_balance").notNull().default(0),
  karma90d: integer("karma_90d").notNull().default(0),
  karmaTier: text("karma_tier").notNull().default("bronze"),
  karmaGiven: integer("karma_given").notNull().default(0),
  karmaReceived: integer("karma_received").notNull().default(0),
  strikes: integer("strikes").notNull().default(0),
  feedBannedUntil: ts("feed_banned_until"),
  ratingAvg: real("rating_avg"),
  ratingCount: integer("rating_count").notNull().default(0),
  sectionVisibility: jsonb("section_visibility").$type<Record<string, boolean>>().notNull().default({}),
  createdAt: created(),
});

export const managerLinks = pgTable("manager_links", {
  id: id(),
  managerUserId: text("manager_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  creatorId: text("creator_id").notNull().references(() => creators.id, { onDelete: "cascade" }),
  status: text("status", { enum: ["pending", "accepted", "revoked"] }).notNull().default("pending"),
  commissionPct: real("commission_pct").notNull().default(15),
  createdAt: created(),
}, (t) => [uniqueIndex("manager_creator_uq").on(t.managerUserId, t.creatorId)]);

export const rateCards = pgTable("rate_cards", {
  id: id(),
  creatorId: text("creator_id").notNull().references(() => creators.id, { onDelete: "cascade" }),
  postType: text("post_type").notNull(),
  price: money("price").notNull(),
  pricing: text("pricing", { enum: ["fixed", "starting_at"] }).notNull().default("starting_at"),
}, (t) => [uniqueIndex("rate_card_uq").on(t.creatorId, t.postType)]);

export type Addons = {
  usageRightsPerMonth?: number; exclusivityPerWeek?: number; tlaPermission?: number; linkInComment?: number;
  pinned?: number; extraRevision?: number; rushPct?: number;
};
export const rateCardSettings = pgTable("rate_card_settings", {
  creatorId: text("creator_id").primaryKey().references(() => creators.id, { onDelete: "cascade" }),
  openToBarter: boolean("open_to_barter").notNull().default(false),
  minDeal: money("min_deal").notNull().default(0),
  retainerDiscounts: jsonb("retainer_discounts").$type<Record<string, number>>().notNull().default({ "3": 5, "6": 10, "12": 15 }),
  addons: jsonb("addons").$type<Addons>().notNull().default({}),
});

export const portfolioPosts = pgTable("portfolio_posts", {
  id: id(),
  creatorId: text("creator_id").notNull().references(() => creators.id, { onDelete: "cascade" }),
  kind: text("kind", { enum: ["collab", "organic"] }).notNull(),
  title: text("title").notNull(),
  brandName: text("brand_name"),
  url: text("url").notNull(),
  screenshotUrl: text("screenshot_url"),
  impressions: integer("impressions"),
  engagements: integer("engagements"),
  createdAt: created(),
});

export const insightSnapshots = pgTable("insight_snapshots", {
  id: id(),
  creatorId: text("creator_id").notNull().references(() => creators.id, { onDelete: "cascade" }),
  source: text("source", { enum: ["self", "screenshot", "export", "admin"] }).notNull(),
  trustLevel: text("trust_level", { enum: ["low", "medium", "high", "verified"] }).notNull(),
  capturedAt: ts("captured_at").notNull().defaultNow(),
  followers: integer("followers"),
  avgImpressions: integer("avg_impressions"),
  engagementRate: real("engagement_rate"), // percent
  postsPerWeek: real("posts_per_week"),
  topFormats: jsonb("top_formats").$type<string[]>().notNull().default([]),
  demographics: jsonb("demographics").$type<Demographics>().notNull().default({}),
  fileUrl: text("file_url"),
  flags: jsonb("flags").$type<string[]>().notNull().default([]),
  confirmed: boolean("confirmed").notNull().default(true),
}, (t) => [index("insight_creator_idx").on(t.creatorId, t.capturedAt)]);

export const insightBadges = pgTable("insight_badges", {
  id: id(),
  creatorId: text("creator_id").notNull().references(() => creators.id, { onDelete: "cascade" }),
  snapshotId: text("snapshot_id").references(() => insightSnapshots.id),
  grantedBy: text("granted_by").notNull().references(() => users.id),
  grantedAt: ts("granted_at").notNull().defaultNow(),
  expiresAt: ts("expires_at").notNull(),
});

// ───────────────────────── taxonomy / config
export const niches = pgTable("niches", { slug: text("slug").primaryKey(), label: text("label").notNull(), active: boolean("active").notNull().default(true) });
export const postTypes = pgTable("post_types", { slug: text("slug").primaryKey(), label: text("label").notNull(), sort: integer("sort").notNull().default(0), active: boolean("active").notNull().default(true) });
export const tdsSections = pgTable("tds_sections", { code: text("code").primaryKey(), label: text("label").notNull(), rateBps: integer("rate_bps").notNull(), active: boolean("active").notNull().default(true) });
export const config = pgTable("config", { key: text("key").primaryKey(), value: jsonb("value").$type<unknown>().notNull(), updatedAt: ts("updated_at").notNull().defaultNow() });

// ───────────────────────── campaigns
export type Brief = { keyMessages: string[]; cta: string; links: string[]; hashtags: string[]; mentions: string[]; dos: string[]; donts: string[]; disclosure: string };
export type Deliverable = { postType: string; qty: number; price?: number };

export const campaigns = pgTable("campaigns", {
  id: id(),
  brandId: text("brand_id").notNull().references(() => brands.id, { onDelete: "cascade" }),
  createdBy: text("created_by").notNull().references(() => users.id),
  title: text("title").notNull(),
  objective: text("objective").notNull(),
  description: text("description").notNull().default(""),
  niches: jsonb("niches").$type<string[]>().notNull().default([]),
  creatorCount: integer("creator_count").notNull().default(1),
  budgetTotal: money("budget_total"),
  budgetMin: money("budget_min"),
  budgetMax: money("budget_max"),
  postTypes: jsonb("post_types").$type<string[]>().notNull().default([]),
  applicationClose: ts("application_close"),
  draftDue: ts("draft_due"),
  liveStart: ts("live_start"),
  liveEnd: ts("live_end"),
  deliverables: jsonb("deliverables").$type<Deliverable[]>().notNull().default([]),
  usageRights: text("usage_rights").notNull().default(""),
  exclusivity: text("exclusivity").notNull().default(""),
  paymentTerms: text("payment_terms").notNull().default("50% advance, 50% on live"),
  briefFileUrl: text("brief_file_url"),
  brief: jsonb("brief").$type<Brief>().notNull().default({ keyMessages: [], cta: "", links: [], hashtags: [], mentions: [], dos: [], donts: [], disclosure: "#ad" }),
  visibility: text("visibility", { enum: ["public", "invite", "both"] }).notNull().default("both"),
  status: text("status", { enum: ["draft", "open", "closed", "archived"] }).notNull().default("draft"),
  publishedAt: ts("published_at"),
  featured: boolean("featured").notNull().default(false),
  createdAt: created(),
}, (t) => [index("campaign_brand_idx").on(t.brandId)]);

export const deals = pgTable("campaign_creators", {
  id: id(),
  campaignId: text("campaign_id").notNull().references(() => campaigns.id, { onDelete: "cascade" }),
  creatorId: text("creator_id").notNull().references(() => creators.id, { onDelete: "cascade" }),
  stage: stageEnum("stage").notNull(),
  prevStage: stageEnum("prev_stage"),
  stageChangedAt: ts("stage_changed_at").notNull().defaultNow(),
  matchScore: integer("match_score"),
  matchReason: text("match_reason"),
  pitch: text("pitch"),
  proposedPrice: money("proposed_price"),
  pastPostIds: jsonb("past_post_ids").$type<string[]>().notNull().default([]),
  agreedAmount: money("agreed_amount"),
  revisionRounds: integer("revision_rounds").notNull().default(2),
  revisionsUsed: integer("revisions_used").notNull().default(0),
  goLiveAt: ts("go_live_at"),
  platformFeeBps: integer("platform_fee_bps").notNull().default(0),
  cancelReason: text("cancel_reason"),
  createdAt: created(),
}, (t) => [uniqueIndex("deal_uq").on(t.campaignId, t.creatorId), index("deal_creator_idx").on(t.creatorId)]);

export const activities = pgTable("activities", {
  id: id(),
  dealId: text("deal_id").notNull().references(() => deals.id, { onDelete: "cascade" }),
  actorUserId: text("actor_user_id").references(() => users.id),
  onBehalfOfCreatorId: text("on_behalf_of_creator_id"),
  type: text("type").notNull(),
  fromStage: text("from_stage"),
  toStage: text("to_stage"),
  note: text("note"),
  createdAt: created(),
}, (t) => [index("activity_deal_idx").on(t.dealId)]);

export const creatorLists = pgTable("creator_lists", {
  id: id(),
  orgId: text("org_id").notNull().references(() => orgs.id, { onDelete: "cascade" }),
  brandId: text("brand_id").references(() => brands.id, { onDelete: "cascade" }), // null = cross-client (agency)
  name: text("name").notNull(),
  createdAt: created(),
});
export const creatorListItems = pgTable("creator_list_items", {
  listId: text("list_id").notNull().references(() => creatorLists.id, { onDelete: "cascade" }),
  creatorId: text("creator_id").notNull().references(() => creators.id, { onDelete: "cascade" }),
}, (t) => [primaryKey({ columns: [t.listId, t.creatorId] })]);

// ───────────────────────── negotiation & messaging
export type Milestone = { label: string; pct: number; due: string };
export const offers = pgTable("offers", {
  id: id(),
  dealId: text("deal_id").notNull().references(() => deals.id, { onDelete: "cascade" }),
  version: integer("version").notNull(),
  authorSide: text("author_side", { enum: ["brand", "creator"] }).notNull(),
  authorUserId: text("author_user_id").notNull().references(() => users.id),
  onBehalfOfCreatorId: text("on_behalf_of_creator_id"),
  deliverables: jsonb("deliverables").$type<Required<Deliverable>[]>().notNull(),
  total: money("total").notNull(),
  timeline: text("timeline").notNull().default(""),
  revisionRounds: integer("revision_rounds").notNull().default(2),
  usageRights: text("usage_rights").notNull().default(""),
  exclusivity: text("exclusivity").notNull().default(""),
  tlaPermission: boolean("tla_permission").notNull().default(false),
  milestones: jsonb("milestones").$type<Milestone[]>().notNull().default([]),
  note: text("note"),
  status: text("status", { enum: ["open", "accepted", "superseded", "withdrawn"] }).notNull().default("open"),
  isAmendment: boolean("is_amendment").notNull().default(false),
  createdAt: created(),
});

export const agreements = pgTable("agreements", {
  id: id(),
  dealId: text("deal_id").notNull().references(() => deals.id, { onDelete: "cascade" }),
  offerId: text("offer_id").notNull().references(() => offers.id),
  pdfUrl: text("pdf_url"),
  brandAgreedAt: ts("brand_agreed_at"), brandAgreedIp: text("brand_agreed_ip"), brandAgreedBy: text("brand_agreed_by"),
  creatorAgreedAt: ts("creator_agreed_at"), creatorAgreedIp: text("creator_agreed_ip"), creatorAgreedBy: text("creator_agreed_by"),
  lockedAt: ts("locked_at"),
  // Optional copy signed outside the app (e.g. Aadhaar eSign) and uploaded by either side
  signedPdfUrl: text("signed_pdf_url"), signedUploadedBy: text("signed_uploaded_by"), signedUploadedAt: ts("signed_uploaded_at"),
  createdAt: created(),
});

export const messages = pgTable("messages", {
  id: id(),
  dealId: text("deal_id").notNull().references(() => deals.id, { onDelete: "cascade" }),
  channel: text("channel", { enum: ["negotiation", "general"] }).notNull(),
  authorUserId: text("author_user_id").references(() => users.id),
  onBehalfOfCreatorId: text("on_behalf_of_creator_id"),
  body: text("body").notNull(),
  offerId: text("offer_id"),
  createdAt: created(),
}, (t) => [index("msg_deal_idx").on(t.dealId, t.channel)]);

// ───────────────────────── content
export type CheckItem = { key: string; label: string; pass: boolean; detail: string; fix?: string };
export const drafts = pgTable("drafts", {
  id: id(),
  dealId: text("deal_id").notNull().references(() => deals.id, { onDelete: "cascade" }),
  version: integer("version").notNull(),
  caption: text("caption").notNull(),
  mediaUrls: jsonb("media_urls").$type<string[]>().notNull().default([]),
  aiCheck: jsonb("ai_check").$type<{ items: CheckItem[]; source: string; summary: string }>(),
  status: text("status", { enum: ["submitted", "changes_requested", "approved"] }).notNull().default("submitted"),
  submittedBy: text("submitted_by").notNull().references(() => users.id),
  onBehalfOfCreatorId: text("on_behalf_of_creator_id"),
  createdAt: created(),
});
export const draftComments = pgTable("draft_comments", {
  id: id(),
  draftId: text("draft_id").notNull().references(() => drafts.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => users.id),
  quote: text("quote"),
  body: text("body").notNull(),
  createdAt: created(),
});
export const livePosts = pgTable("live_posts", {
  dealId: text("deal_id").primaryKey().references(() => deals.id, { onDelete: "cascade" }),
  url: text("url").notNull(),
  screenshotUrl: text("screenshot_url"),
  liveCaption: text("live_caption").notNull().default(""),
  diffFlags: jsonb("diff_flags").$type<string[]>().notNull().default([]),
  verifiedAt: ts("verified_at"),
  createdAt: created(),
});
export const performanceReports = pgTable("performance_reports", {
  id: id(),
  dealId: text("deal_id").notNull().references(() => deals.id, { onDelete: "cascade" }),
  day: integer("day").notNull(),
  impressions: integer("impressions").notNull(),
  reactions: integer("reactions").notNull().default(0),
  comments: integer("comments").notNull().default(0),
  reposts: integer("reposts").notNull().default(0),
  clicks: integer("clicks").notNull().default(0),
  fileUrl: text("file_url"),
  source: text("source").notNull().default("self"),
  createdAt: created(),
});

// ───────────────────────── money
export type LineItem = { description: string; qty: number; rate: number; amount: number };
export const invoices = pgTable("invoices", {
  id: id(),
  dealId: text("deal_id").references(() => deals.id, { onDelete: "set null" }),
  creatorId: text("creator_id").notNull().references(() => creators.id, { onDelete: "cascade" }),
  brandId: text("brand_id").references(() => brands.id),
  number: text("number").notNull(),
  invoiceDate: ts("invoice_date").notNull(),
  dueDate: ts("due_date").notNull(),
  placeOfSupply: text("place_of_supply").notNull(),
  creatorState: text("creator_state").notNull(),
  sac: text("sac").notNull().default("998361"),
  gstRegistered: boolean("gst_registered").notNull(),
  gstRateBps: integer("gst_rate_bps").notNull().default(0),
  subtotal: money("subtotal").notNull(),
  cgst: money("cgst").notNull().default(0),
  sgst: money("sgst").notNull().default(0),
  igst: money("igst").notNull().default(0),
  total: money("total").notNull(),
  tdsSection: text("tds_section"),
  tdsRateBps: integer("tds_rate_bps").notNull().default(0),
  tdsAmount: money("tds_amount").notNull().default(0),
  netReceivable: money("net_receivable").notNull(),
  lineItems: jsonb("line_items").$type<LineItem[]>().notNull(),
  billTo: jsonb("bill_to").$type<{ legalName: string; address: string; gstin: string; stateCode: string }>().notNull(),
  notes: text("notes").notNull().default(""),
  pdfUrl: text("pdf_url"),
  uploaded: boolean("uploaded").notNull().default(false),
  // GST e-invoicing: filled in by the creator after registering the invoice on the government IRP
  irn: text("irn"), irnAckNo: text("irn_ack_no"), irnAckDate: ts("irn_ack_date"), irnQr: text("irn_qr"),
  sentAt: ts("sent_at"),
  createdAt: created(),
}, (t) => [uniqueIndex("invoice_number_uq").on(t.creatorId, t.number)]);

export const invoiceCounters = pgTable("invoice_counters", {
  creatorId: text("creator_id").notNull().references(() => creators.id, { onDelete: "cascade" }),
  fy: text("fy").notNull(),
  next: integer("next").notNull().default(1),
}, (t) => [primaryKey({ columns: [t.creatorId, t.fy] })]);

export const payments = pgTable("payments", {
  id: id(),
  dealId: text("deal_id").notNull().references(() => deals.id, { onDelete: "cascade" }),
  invoiceId: text("invoice_id").references(() => invoices.id, { onDelete: "set null" }),
  milestone: text("milestone").notNull(),
  amount: money("amount").notNull(),
  dueDate: ts("due_date"),
  status: text("status", { enum: ["not_due", "due", "overdue", "marked_paid", "receipt_confirmed", "disputed"] }).notNull().default("not_due"),
  utr: text("utr"),
  markedPaidAt: ts("marked_paid_at"),
  confirmedAt: ts("confirmed_at"),
  remindersSent: jsonb("reminders_sent").$type<string[]>().notNull().default([]),
  paymentProvider: text("payment_provider").notNull().default("manual"),
  escrowState: text("escrow_state"),
  createdAt: created(),
});

export const offplatformDeals = pgTable("offplatform_deals", {
  id: id(),
  creatorId: text("creator_id").notNull().references(() => creators.id, { onDelete: "cascade" }),
  brandName: text("brand_name").notNull(),
  description: text("description").notNull().default(""),
  amount: money("amount").notNull(),
  tdsAmount: money("tds_amount").notNull().default(0),
  goLiveAt: ts("go_live_at"),
  dueDate: ts("due_date"),
  paidAt: ts("paid_at"),
  createdAt: created(),
});

export const ratings = pgTable("ratings", {
  id: id(),
  dealId: text("deal_id").notNull().references(() => deals.id, { onDelete: "cascade" }),
  raterSide: text("rater_side", { enum: ["brand", "creator"] }).notNull(),
  raterUserId: text("rater_user_id").notNull().references(() => users.id),
  scores: jsonb("scores").$type<Record<string, number>>().notNull(),
  comment: text("comment").notNull().default(""),
  createdAt: created(),
}, (t) => [uniqueIndex("rating_uq").on(t.dealId, t.raterSide)]);

export const disputes = pgTable("disputes", {
  id: id(),
  kind: text("kind", { enum: ["payment", "content", "karma"] }).notNull(),
  dealId: text("deal_id").references(() => deals.id, { onDelete: "cascade" }),
  karmaEngagementId: text("karma_engagement_id"),
  raisedBy: text("raised_by").notNull().references(() => users.id),
  reason: text("reason").notNull(),
  status: text("status", { enum: ["open", "resolved", "rejected"] }).notNull().default("open"),
  resolutionNote: text("resolution_note"),
  resolvedBy: text("resolved_by"),
  createdAt: created(),
});

// ───────────────────────── karma
export const karmaPosts = pgTable("karma_posts", {
  id: id(),
  creatorId: text("creator_id").notNull().references(() => creators.id, { onDelete: "cascade" }),
  url: text("url").notNull(),
  brandName: text("brand_name").notNull(),
  ask: text("ask").notNull().default(""),
  niche: text("niche").notNull(),
  cost: integer("cost").notNull(),
  status: text("status", { enum: ["active", "closed", "removed"] }).notNull().default("active"),
  createdAt: created(),
});
export const karmaEngagements = pgTable("karma_engagements", {
  id: id(),
  postId: text("post_id").notNull().references(() => karmaPosts.id, { onDelete: "cascade" }),
  engagerId: text("engager_id").notNull().references(() => creators.id, { onDelete: "cascade" }),
  type: text("type", { enum: ["like", "comment", "repost"] }).notNull(),
  proofUrl: text("proof_url"),
  screenshotUrl: text("screenshot_url"),
  commentText: text("comment_text"),
  status: text("status", { enum: ["pending", "confirmed", "auto_confirmed", "flagged", "rejected", "clawed_back"] }).notNull().default("pending"),
  points: integer("points").notNull().default(0),
  flagReason: text("flag_reason"),
  reviewedAt: ts("reviewed_at"),
  auditState: text("audit_state", { enum: ["none", "queued", "passed", "failed"] }).notNull().default("none"),
  createdAt: created(),
}, (t) => [uniqueIndex("karma_eng_uq").on(t.postId, t.engagerId, t.type)]);
export const karmaLedger = pgTable("karma_ledger", {
  id: id(),
  creatorId: text("creator_id").notNull().references(() => creators.id, { onDelete: "cascade" }),
  delta: integer("delta").notNull(),
  reason: text("reason", { enum: ["earn", "share_cost", "confirm_bonus", "clawback", "decay", "admin", "signup"] }).notNull(),
  refId: text("ref_id"),
  createdAt: created(),
}, (t) => [index("karma_ledger_idx").on(t.creatorId, t.createdAt)]);
export const karmaFlags = pgTable("karma_flags", {
  id: id(),
  creatorId: text("creator_id").notNull().references(() => creators.id, { onDelete: "cascade" }),
  engagementId: text("engagement_id"),
  kind: text("kind", { enum: ["owner_flag", "duplicate", "velocity", "ring", "audit"] }).notNull(),
  details: text("details").notNull(),
  status: text("status", { enum: ["open", "upheld", "dismissed"] }).notNull().default("open"),
  createdAt: created(),
});

// ───────────────────────── cross-cutting
export const notifications = pgTable("notifications", {
  id: id(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  type: text("type").notNull(),
  title: text("title").notNull(),
  body: text("body").notNull().default(""),
  link: text("link"),
  dedupKey: text("dedup_key"),
  readAt: ts("read_at"),
  createdAt: created(),
}, (t) => [index("notif_user_idx").on(t.userId, t.createdAt), uniqueIndex("notif_dedup_uq").on(t.userId, t.dedupKey)]);

export const files = pgTable("files", {
  id: id(),
  ownerUserId: text("owner_user_id").references(() => users.id, { onDelete: "set null" }),
  key: text("key").notNull(),
  name: text("name").notNull(),
  mime: text("mime").notNull(),
  size: integer("size").notNull(),
  purpose: text("purpose").notNull(),
  isPublic: boolean("is_public").notNull().default(false),
  createdAt: created(),
});

export const auditLog = pgTable("audit_log", {
  id: id(),
  actorUserId: text("actor_user_id"),
  action: text("action").notNull(),
  entity: text("entity").notNull(),
  entityId: text("entity_id").notNull(),
  data: jsonb("data").$type<unknown>(),
  ip: text("ip"),
  createdAt: created(),
}, (t) => [index("audit_entity_idx").on(t.entity, t.entityId)]);

export const aiCalls = pgTable("ai_calls", {
  id: id(),
  feature: text("feature").notNull(),
  model: text("model").notNull(),
  ok: boolean("ok").notNull(),
  fallbackUsed: boolean("fallback_used").notNull().default(false),
  latencyMs: integer("latency_ms").notNull().default(0),
  inputTokens: integer("input_tokens"),
  outputTokens: integer("output_tokens"),
  error: text("error"),
  userId: text("user_id"),
  createdAt: created(),
});

export const jobs = pgTable("jobs", {
  id: id(),
  type: text("type").notNull(),
  payload: jsonb("payload").$type<Record<string, unknown>>().notNull().default({}),
  runAt: ts("run_at").notNull().defaultNow(),
  status: text("status", { enum: ["queued", "running", "done", "failed"] }).notNull().default("queued"),
  attempts: integer("attempts").notNull().default(0),
  lastError: text("last_error"),
  createdAt: created(),
});

export const featured = pgTable("featured", {
  id: id(),
  kind: text("kind", { enum: ["campaign", "creator"] }).notNull(),
  refId: text("ref_id").notNull(),
  createdAt: created(),
});

// ───────────────────────── monetisation-ready (off in V1)
export const plans = pgTable("plans", {
  id: id(), code: text("code").notNull().unique(), audience: text("audience", { enum: ["brand", "agency", "creator"] }).notNull(),
  name: text("name").notNull(), priceMonthly: money("price_monthly").notNull().default(0), features: jsonb("features").$type<string[]>().notNull().default([]), active: boolean("active").notNull().default(false),
});
export const subscriptions = pgTable("subscriptions", {
  id: id(), planId: text("plan_id").notNull().references(() => plans.id), orgId: text("org_id"), creatorId: text("creator_id"),
  status: text("status").notNull().default("inactive"), startsAt: ts("starts_at"), endsAt: ts("ends_at"),
});
export const boosts = pgTable("boosts", {
  id: id(), kind: text("kind", { enum: ["featured_campaign", "featured_creator"] }).notNull(), refId: text("ref_id").notNull(),
  startsAt: ts("starts_at").notNull(), endsAt: ts("ends_at").notNull(), pricePaid: money("price_paid").notNull().default(0),
});
export const featureFlags = pgTable("feature_flags", { key: text("key").primaryKey(), enabled: boolean("enabled").notNull().default(false), description: text("description").notNull().default("") });
