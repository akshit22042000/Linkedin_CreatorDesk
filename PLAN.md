# CreatorDesk — Build Plan

## Stack choice

**Next.js 16 (App Router, React 19, Server Components + Server Actions) · TypeScript strict · Drizzle ORM on Postgres · PGlite for zero-setup local dev/tests · custom session auth (email+password, Google OAuth) · SSE for realtime · DB-backed job queue · pdf-lib for PDFs · exceljs/papaparse for analytics exports · Anthropic SDK behind `backend/src/server/ai` · Vitest + ESLint.**

Justification: Next.js gives server rendering, colocated server mutations (Server Actions) and API routes in one TypeScript codebase, so pages can stay thin while all logic lives in `backend/src/server/services`. Drizzle is a typed, SQL-first ORM with generated SQL migrations and runs unchanged on node-postgres-compatible drivers *and* on PGlite (real Postgres compiled to WASM). That last point matters: this machine has no Postgres/Docker, and PGlite lets `npm run dev` / `npm test` work with zero infrastructure while production simply sets `DATABASE_URL`. Auth is hand-rolled (scrypt + DB sessions + a plain OAuth2 code flow for Google) because the role/org model is custom and the surface is small; it avoids adapter mismatch with a bespoke schema. SSE + an in-process event bus gives near-realtime threads/notifications without another service (swap for Redis pub/sub when horizontally scaled). Jobs are idempotent sweeps (payments, karma, insights) run by an in-process ticker (`backend/src/index.ts`), `POST /api/cron`, or `npm run jobs`, so reminders/audits work identically in dev and prod (a `jobs` table exists for future queued work). pdf-lib is pure JS (no headless Chrome) for invoice/media-kit/agreement PDFs.

## Architecture

```
Browser ──► Next.js App Router (RSC pages, thin)
              │  server actions (src/app/**/actions.ts) → zod-validate → services
              ▼
        src/server/services/*   (business logic, row-level authz via `authz.ts`)
              │
   ┌──────────┼───────────┬────────────┬───────────┬──────────┐
   db (Drizzle)  state machine  karma engine  ai/ module  storage   notify (in-app/email/WhatsApp iface)
   Postgres/PGlite  lifecycle.ts  karma/rules.ts  Anthropic   local disk/S3-ready   + SSE bus
              ▲
   jobs runner (reminders, karma auto-confirm/audits/decay, badge expiry)
```

- **Authorisation**: every service function takes a `Ctx` (user, active org, role). `authz.ts` exposes `can(ctx, action, resource)` plus scoped query helpers (e.g. `campaignsVisibleTo(ctx)`). Brands only ever query rows where `org_id = ctx.orgId`; creators only rows where `creator_id ∈ ctx.creatorIds` (own + managed roster).
- **Design system**: `frontend/src/styles/tokens.css` (CSS variables) + `backend/src/shared/tokens.ts` (same values, TS). `frontend/src/styles/ui.css` styles the UI kit using only variables. `frontend/src/components/ui/*` is the kit. No colours in components.

## Folder structure

```
creatordesk/
  PLAN.md SCREENS.md README.md render.yaml
  frontend/                Next.js on Vercel, no database access
    src/app/               routes (see SCREENS.md) and thin server actions
    src/components/        ui/ is the UI kit, the rest are feature components
    src/api/               backend client: load() for pages, submit()/call() for actions, contract.d.ts (generated)
    src/shared/            generated copy of backend/src/shared
    src/styles/            tokens.css, ui.css
  backend/                 Hono API on Render
    drizzle/               generated SQL migrations
    fixtures/              sample LinkedIn analytics exports (csv/xlsx)
    scripts/               migrate, seed, bootstrap, jobs, contract
    tests/                 vitest
    src/index.ts app.ts    server and routes; rpc.ts and runtime.ts handle calls from the frontend
    src/pages/             data for each page
    src/actions/           form and button handlers: parse input, call services
    src/routes/            sign-in, files, PDFs, live events, cron
    src/shared/            used by both sides: format, tax, lifecycle, permissions, labels, diff, tokens
    src/server/            db/, auth/, authz.ts, karma/, parsers/, ai/, services/, jobs/, storage, pdf, events, notify
```

## Data model (Drizzle, Postgres)

Identity & orgs
- `users` (id, email unique, name, password_hash?, google_sub?, avatar_url, is_admin, status: active|suspended|banned, consent_at, deleted_at)
- `sessions` (id token-hash, user_id, expires_at)
- `orgs` (id, kind: brand|agency, name, slug, verified, created_by) — agencies manage client brands
- `org_members` (org_id, user_id, seat_role: owner|manager|viewer)
- `brands` (id, org_id → owning org (brand org or agency), legal_name, display_name, gstin_enc, billing_address, state_code, logo_url, website, industry, verified, client_share_token) — an agency org owns several `brands`; a brand org owns exactly one.
- `brand_guidelines` (brand_id, tone, dos[], donts[], mandatory_hashtags[], mandatory_mentions[], mandatory_links[], banned_words[], competitors[], disclosure_required, assets[])
- `brand_viewers` (brand_id, user_id) — client view-only access

Creators
- `creators` (id, user_id, slug, linkedin_url, name, photo_url, headline, city, state_code, languages[], niches[], audience_types[], followers, bio, positioning, pan_enc, gstin_enc, bank_enc (json), upi_enc, verified, karma_balance, karma_90d, karma_tier, strikes, feed_banned_until, rating_avg, section_visibility jsonb, availability)
- `manager_links` (manager_user_id, creator_id, status: pending|accepted|revoked, commission_pct)
- `rate_cards` (creator_id, post_type, price, pricing: fixed|starting_at) + `rate_card_settings` (creator_id, open_to_barter, min_deal, retainer_discounts jsonb {3:5,6:10,12:15}, addons jsonb)
- `portfolio_posts` (creator_id, kind: collab|organic, brand_name, url, screenshot, impressions, engagements, featured)
- `insight_snapshots` (creator_id, source: self|screenshot|export|admin, trust_level: low|medium|high|verified, captured_at, followers, avg_impressions, engagement_rate, posts_per_week, demographics jsonb {seniority, industry, geography}, file_url, flags[])
- `insight_badges` (creator_id, granted_by, granted_at, expires_at)

Taxonomy/config (admin-editable)
- `niches`, `post_types`, `tds_sections` (code, label, rate_bps), `config` (key → jsonb: gst_rate_bps, karma values, caps, tier thresholds, apply limits, early-access hours, ranking weights)

Campaigns
- `campaigns` (id, brand_id, title, objective, niches[], creator_count, budget_total, budget_min, budget_max, post_types[], application_close, draft_due, live_start, live_end, deliverables jsonb, usage_rights, exclusivity, payment_terms, brief_file, brief jsonb {key_messages, cta, links, hashtags, mentions, dos, donts}, visibility: public|invite|both, status: draft|open|closed|archived, published_at, featured)
- `campaign_creators` (**the deal row**; id, campaign_id, creator_id, stage, stage_changed_at, match_score, match_reason, pitch, proposed_price, agreed_amount, revision_rounds, revisions_used, live_url, go_live_at, platform_fee_bps default 0, cancel_reason, rejected_template)
- `activities` (deal_id, actor_user_id, on_behalf_of_creator_id?, type, from_stage, to_stage, payload, created_at) — timeline both sides see
- `creator_lists` + `creator_list_items`

Negotiation
- `threads` (id, deal_id, kind: negotiation|general)
- `messages` (thread_id, author_user_id, on_behalf_of_creator_id?, body, offer_id?, created_at)
- `offers` (id, deal_id, version, author_side: brand|creator, author_user_id, on_behalf_of, deliverables jsonb [{post_type, qty, price}], total, timeline jsonb, revision_rounds, usage_rights, exclusivity, tla_permission, payment_milestones jsonb [{label, pct, due_rule}], status: open|countered|accepted|superseded, is_amendment)
- `agreements` (deal_id, offer_id, pdf_url, brand_agreed_at/ip/user, creator_agreed_at/ip/user, locked_at)

Content
- `drafts` (deal_id, version, caption, media_urls[], ai_check jsonb, status: submitted|changes_requested|approved, submitted_by)
- `draft_comments` (draft_id, user_id, anchor_start, anchor_end, body)
- `live_posts` (deal_id, url, screenshot, live_caption, diff_flags[], verified_at)
- `performance_reports` (deal_id, day: 3|7, impressions, reactions, comments, reposts, file_url, source)

Money
- `invoices` (id, deal_id, creator_id, brand_id, number, series_fy, invoice_date, due_date, place_of_supply, sac, creator_state, gst_registered, gst_rate_bps, cgst, sgst, igst, subtotal, tds_section, tds_rate_bps, tds_amount, total, net_receivable, line_items jsonb, bill_to jsonb, bank_block jsonb, notes, pdf_url, uploaded (bool), sent_at)
- `invoice_counters` (creator_id, fy, next)
- `payments` (id, deal_id, invoice_id?, milestone, amount, due_date, status: not_due|due|overdue|marked_paid|receipt_confirmed|disputed, utr, marked_paid_at, confirmed_at, payment_provider default 'manual', escrow_state nullable)
- `offplatform_deals` (creator_id, brand_name, amount, post_type, go_live, due_date, paid_at, tds)
- `ratings` (deal_id, rater_side, scores jsonb, comment) → derived `brands.pays_on_time_score`, `creators.rating_avg`
- `disputes` (id, kind: payment|content|karma, deal_id?, karma_engagement_id?, raised_by, status, resolution_note, resolved_by)

Karma
- `karma_posts` (id, creator_id, url, brand_name, ask, niche, cost, created_at, status)
- `karma_engagements` (id, post_id, engager_id, type: like|comment|repost, proof_url, screenshot, comment_text, status: pending|confirmed|auto_confirmed|flagged|clawed_back, points, reviewed_at, audit_state: none|queued|passed|failed, similarity_flag)
- `karma_ledger` (creator_id, delta, reason, ref_id, created_at) — balance = sum; 90d rolling = sum where created_at > now-90d
- `karma_flags` (engagement_id?, creator_id, kind: owner_flag|duplicate|velocity|ring|audit, details)

Cross-cutting
- `notifications` (user_id, type, title, body, link, read_at), `notification_prefs`
- `files` (id, owner_user_id, key, mime, size, purpose)
- `audit_log` (actor_user_id, action, entity, entity_id, before, after, ip, created_at) — admin actions + deal records
- `ai_calls` (feature, model, ok, latency_ms, input_tokens, output_tokens, error, fallback_used, created_at)
- `jobs` (id, type, payload, run_at, status, attempts, last_error)
- Monetisation (off): `plans`, `subscriptions`, `boosts`, `feature_flags`; `campaign_creators.platform_fee_bps` (0), `payments.payment_provider` ('manual').

## Campaign state machine (`backend/src/shared/lifecycle.ts`)

Stages: `invited, applied, shortlisted, negotiating, deal_locked, drafting, draft_submitted, changes_requested, approved, scheduled, live, live_verified, performance_reported, invoice_raised, payment_due, paid_marked, receipt_confirmed, closed, rated` + exits `rejected, withdrawn, cancelled, disputed`.

Transition table (event → from → to, allowed actor side):
| event | from | to | by |
|---|---|---|---|
| shortlist | applied, invited* | shortlisted | brand |
| accept_invite | invited | shortlisted | creator |
| start_negotiation | shortlisted | negotiating | either |
| lock_deal | negotiating | deal_locked | system (both agreed) |
| start_drafting | deal_locked | drafting | creator/system |
| submit_draft | drafting, changes_requested | draft_submitted | creator |
| request_changes | draft_submitted | changes_requested | brand |
| approve_draft | draft_submitted | approved | brand |
| schedule | approved | scheduled | creator |
| go_live | approved, scheduled | live | creator |
| verify_live | live | live_verified | brand |
| report_performance | live_verified | performance_reported | creator |
| raise_invoice | live_verified, performance_reported | invoice_raised | creator |
| payment_due | invoice_raised | payment_due | system |
| mark_paid | invoice_raised, payment_due | paid_marked | brand |
| confirm_receipt | paid_marked | receipt_confirmed | creator |
| close | receipt_confirmed | closed | system/either |
| rate | closed | rated | either |
| reject | invited, applied, shortlisted, negotiating | rejected | brand |
| withdraw | invited, applied, shortlisted, negotiating | withdrawn | creator |
| cancel (reason) | any non-terminal ≥ deal_locked | cancelled | either |
| dispute | deal_locked … paid_marked | disputed | either |
| resolve_dispute | disputed | (stored previous stage) or cancelled | admin |

`transition(ctx, dealId, event, payload)` validates the event, actor side and guard (e.g. revision rounds), writes `campaign_creators.stage`, inserts an `activities` row, emits notifications and SSE events — one place in code. Each stage maps to "what's needed from the creator/brand" text (shown on every pipeline card).

## Karma rules engine (`backend/src/server/karma/rules.ts`, pure, config-driven)

Config (table `config.karma`): `{ like:1, comment:4, repost:6, share_cost:20, daily_cap:60, owner_fast_confirm_bonus:1, fast_confirm_hours:24, auto_confirm_hours:48, min_comment_words:15, similarity_threshold:0.8, decay_pct_month:10, inactive_days:30, audit_sample_pct:7, strikes_ban:3, ban_days:30, velocity_per_hour:12, tiers:{bronze:0,silver:150,gold:400,platinum:900}, apply_limits:{bronze:5,silver:10,gold:20,platinum:null}, early_access_hours:24, ranking_weight:0.1 }`.
- `pointsFor(type, commentText, priorComments)` → validates comment length & Jaccard/shingle similarity vs the engager's previous comments (dup → 0 + flag).
- `applyDailyCap(earnedToday, points)`; self-engagement rejected; velocity check (> N proofs/hour → flag).
- Lifecycle: proof → `pending` → owner confirm (+points to engager, +1 to owner if < 24h) / flag (→ admin queue) / auto-confirm after 48h (job). Points are credited on confirm, through `karma_ledger`.
- Audit job samples `audit_sample_pct`% of confirmed engagements + all from flagged accounts → admin queue; fail ⇒ clawback ledger entry + strike; strikes ≥ 3 ⇒ `feed_banned_until = now+30d`.
- Decay job: monthly, if no ledger activity in 30 days, −10% of balance.
- Tier = thresholds on rolling-90-day *earned* karma. Reciprocity = given ÷ received.
- Ring detection: for each creator, if ≥ 80% of the engagements they give over 30 days go to ≤ 3 creators who reciprocate, flag the group.
- Ranking: `relevance = fit*(1-w) + tierScore*w` with w capped at 0.15. Engagement metrics shown to brands always come from insight snapshots, never karma.

## Phased build

- **P1** Auth (email + Google), orgs/seats, roles, design tokens + UI kit, creator onboarding, media kit (public link + PDF), brand profile & guidelines, admin shell, seed.
- **P2** Campaign builder (stepper + AI brief helper), marketplace, applications, discovery & filters, shortlist, lists, compare.
- **P3** Negotiation (structured, versioned offers, diff, lock, agreement PDF, I agree w/ IP), state machine + timeline, messaging, notifications (+SSE).
- **P4** Content review (AI compliance, versions + diff, inline comments), live verification, performance reports.
- **P5** Invoices (GST/TDS, series, PDF, upload), payments tracking, reminders job, ledger + CSV, ratings, disputes.
- **P6** Karma feed, proof, peer check, auto-confirm, audits, tiers, decay, ranking boost, apply limits, leaderboard.
- **P7** Insights (self, screenshot AI, export parser, badges), AI search/match, agency + talent-manager features, admin queues & metrics, DPDP settings (export/delete), SCREENS.md, README.md.

Each phase ends with `npm run check` green (tsc, eslint, vitest), `npm run db:reset` seeding, and a commit.

## Decisions (where the brief is silent)

1. **PGlite in dev/test** when `DATABASE_URL` is unset; same migrations run on real Postgres in prod.
2. **Money stored as integer paise** (`bigint` → number); rates as basis points. Display via `formatINR`.
3. **A brand org has exactly one `brand`; an agency org owns many `brands`** (client brands). Brand switcher = choosing `activeBrandId` cookie within the agency.
4. **Creator ↔ user is 1:1**; a talent manager is a user with role `manager` and links to creators through `manager_links`. Acting "on behalf" stores both user id and creator id on every activity/message/offer.
5. **Primary role** is chosen at signup (brand / agency / creator / manager); admins are flagged users. One user can belong to several orgs; active org stored in a cookie.
6. **Encryption at rest**: AES-256-GCM, key from `ENCRYPTION_KEY` (32-byte base64); dev falls back to a derived key and logs a warning. UI only ever receives masked values.
7. **Email** goes through a `Notifier` interface; default `ConsoleEmailProvider` logs; `WhatsAppProvider` stub.
8. **File storage** is a `Storage` interface with a local-disk implementation (`.data/uploads`, served through an authenticated route); S3 adapter stubbed.
9. **AI**: one module `backend/src/server/ai`. Model from `AI_MODEL` (default `claude-opus-5-5`), key from `ANTHROPIC_API_KEY`. With no key every feature returns a deterministic heuristic result marked `source: "heuristic"` so the UI still works. All calls logged in `ai_calls`. Structured outputs via JSON schema.
10. **Invoice series** = creator initials + FY (`AG/2026-27/007`), FY starts 1 April (IST).
11. **TDS defaults** (editable config, verify with CA): 194J professional 10%, 194J technical 2%, 194C individual 1%, 194C other 2%, 194R 10%, None 0%. TDS computed on taxable value excluding GST. GST default 18%; SAC default 998361 (advertising services) — editable.
12. **Payment status** `due` when due date ≤ today+3 days; `overdue` after due date; reminders at due, +7, +15 (dedup via `notifications` key).
13. **Apply limits** counted over a rolling 7 days.
14. **Rate benchmark**: niche + follower band (<10k, 10–50k, 50–150k, 150k+), shown only when ≥ 5 creators.
15. **Realtime**: SSE per user; event bus is in-process (single node). Pages refresh via `router.refresh()` on events.
16. **Comment similarity**: word-shingle Jaccard ≥ 0.8 against the engager's last 50 comments = duplicate.
17. **Disclosure tags** accepted: #ad, #sponsored, #collab, #partnership, #paidpartnership, "Paid partnership".
18. **Live caption diff**: normalised whitespace, word-level diff; any added/removed word flags a difference.
19. No LinkedIn scraping or automation anywhere: post URLs are stored and opened by humans only.
