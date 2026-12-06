# CreatorDesk — screens

Every screen in the app, who can see it, and what it does. Paths are relative to `APP_URL` (dev: `http://localhost:3100` or `:3000`).
Demo logins are listed in the README. "Phase" is the build phase that added the screen.

Roles: **C** creator · **M** talent manager · **B** brand (owner/manager seat) · **BV** brand view-only seat · **A** agency · **CV** agency client viewer · **AD** admin · **P** public (no login).

## Public & auth

| Path | Who | What it does | Phase |
|---|---|---|---|
| `/` | P | Landing page with value props for brands and creators, sign-up CTAs | P1 |
| `/login` | P | Email + password, "Continue with Google", one-click demo logins (dev, or `DEMO_LOGIN=1`) | P1 |
| `/signup` | P | Create an account: pick a role (brand / agency / creator / manager), DPDP consent checkbox | P1 |
| `/privacy`, `/terms` | P | Privacy notice (DPDP) and terms | P1 |
| `/suspended` | Suspended users | Explains the account is suspended | P1 |
| `/kit/[slug]` | P | Public media kit: bio, stats with trust labels, audience, portfolio, brands, rates (each section can be hidden) | P1 |
| `/kit/[slug]/pdf` | P | Media kit as a PDF download | P1 |
| `/share/[token]` | P (token) | Read-only campaign report an agency shares with a client: creators, stages, live links, impressions/ER; no personal or financial identifiers; `noindex` | P7 |

## Creator (and talent manager acting for a creator via `?creator=`)

| Path | Who | What it does | Phase |
|---|---|---|---|
| `/creator` | C | Home: follower/impression/ER/Karma tiles, money summary (received/outstanding/overdue), next steps per deal, setup checklist | P1, P5 |
| `/creator/onboarding` | C | Stepper: LinkedIn URL, niches, audience types, languages, city/state, availability | P1 |
| `/creator/profile` | C, M | Tabs **Profile** (edit details, AI bio writer), **Rates** (rate card per post type, add-ons, retainer discounts, benchmark when ≥5 peers), **Portfolio** (collab + organic posts), **Media kit** (section visibility, preview, public link) | P1 |
| `/creator/insights` | C, M | Four trust layers: self-reported form, analytics screenshot (AI reads, creator confirms, edits noted), LinkedIn export upload (parsed: impressions, engagements, followers, demographics), badge status; history with inconsistency flags | P7 |
| `/creator/marketplace` | C, M | Open campaigns with match score, filters, early-access label for Gold+, weekly apply quota by Karma tier | P2 |
| `/creator/marketplace/[id]` | C, M | Campaign brief, brand pays-on-time score, AI "why you match", apply with pitch (AI pitch helper) and price (AI price suggestion) | P2 |
| `/creator/campaigns` | C, M | Pipeline board / list of all deals with stage, next action, due date and payment status | P3 |
| `/creator/ledger` | C, M | Tabs **Overview** (billed, received, outstanding, overdue, TDS; by month and brand), **Invoices**, **Payments**, **Off-platform** (log deals made outside CreatorDesk); CSV export | P5 |
| `/creator/calendar` | C, M | Agenda of draft deadlines, go-live dates and expected payments | P5 |
| `/creator/settings` | C, M, all | Tax & payout details (PAN, GSTIN, bank, UPI encrypted and shown masked; invoice signature), talent-manager invites (accept / decline / remove), privacy & data (JSON export, account deletion) | P1, P7 |
| `/karma` | C | Karma tiles (balance, 90-day, reciprocity, weekly applications) and tabs **Feed** (niche-first, open on LinkedIn, submit proof), **Share a post** (costs Karma), **History** (ledger + your proofs), **Leaderboard** (weekly, by niche) | P6 |
| `/karma/queue` | C | Peer check: confirm or flag each proof on your posts; shows when it auto-confirms (48h) | P6 |

## Talent manager

| Path | Who | What it does | Phase |
|---|---|---|---|
| `/manager` | M | Roster: each creator's status, active deals, items needing action, booked/outstanding, commission; quick links to act for them; invite a creator by email with commission % | P7 |

Managers also use the creator screens above (marketplace, campaigns, deal pages, ledger, insights, profile). Every action is recorded as "by manager on behalf of creator".

## Brand & agency

| Path | Who | What it does | Phase |
|---|---|---|---|
| `/brand` | B, BV, A, CV | Dashboard: active campaigns, creators booked, committed spend, overdue payments, "needs your action" list, pipeline counts, pays-on-time | P1, P5 |
| `/brand/profile` | B, A | Brand profile (legal name, GSTIN encrypted, billing address, state) and guidelines (tone, banned words, competitors, mandatory hashtags/mentions/links) | P1 |
| `/brand/team` | B, A | Seats: owner / manager / view-only | P1 |
| `/brand/clients` | A | Agency client brands: add or edit a client, add client viewers, create or rotate the client share link | P1, P7 |
| `/brand/campaigns` | B, BV, A, CV | Campaign list with applications and deal counts | P2 |
| `/brand/campaigns/new` | B, A | Campaign builder stepper with AI brief helper (paste text or a PDF and it fills the fields) | P2 |
| `/brand/campaigns/[id]` | B, BV, A, CV | Tabs **Overview**, **Applications** (match score, price vs budget, trust, tier, rating; bulk shortlist/reject with templates), **Pipeline** (kanban by stage) | P2, P3 |
| `/brand/campaigns/[id]/edit` | B, A | Edit campaign, publish, close | P2 |
| `/brand/discover` | B, A | Creator search with every filter in the brief, AI natural-language search, Karma-boosted relevance (capped weight), add to list, invite | P2 |
| `/brand/creators/[slug]` | B, A | Creator profile for brands (media kit with trust labels, ratings, Karma tier shown separately from engagement) | P2 |
| `/brand/lists`, `/brand/lists/[id]` | B, A | Saved creator lists (agency: per client or across clients) | P2 |
| `/brand/compare` | B, A | Side-by-side comparison of up to 4 creators | P2 |
| `/brand/payments` | B, BV, A, CV | Payables: outstanding, overdue, due in 7 days, paid; mark paid with UTR; invoice links showing the TDS to deduct | P5 |
| `/brand/calendar` | B, BV, A, CV | Content calendar of drafts due, go-lives and payment due dates | P5 |

## Shared deal workspace

| Path | Who | What it does | Phase |
|---|---|---|---|
| `/deals/[id]?tab=overview` | Both sides, AD | Stage header with next action, available transitions, dispute, deal summary | P3 |
| `?tab=negotiation` | Both sides | Structured, versioned offers (deliverables, timeline, revisions, usage rights, exclusivity, TLA, milestones) with diff, counter, accept, "I agree" with IP logged, agreement PDF, amendments, AI price helper | P3 |
| `?tab=content` | Both sides | Draft submit (caption + media), AI compliance checklist with fixes, version diff, quoted comments, approve / request changes (revision rounds), live link + pasted caption with diff flags, live verification, T+3/T+7 performance with "extract from screenshot" | P4 |
| `?tab=payments` | Both sides | Create invoice (prefilled by AI or rules; GST CGST/SGST or IGST; TDS; live preview; upload your own PDF), invoice list with PDF, payment schedule (mark paid with UTR, confirm receipt), ratings after close | P5 |
| `?tab=messages` | Both sides | General message thread (realtime via SSE) | P3 |
| `?tab=timeline` | Both sides, AD | Full activity log including on-behalf attribution and stage changes | P3 |

## Notifications & search

| Path | Who | What it does | Phase |
|---|---|---|---|
| `/notifications` | All | Notification centre (read / mark all read); bell in the topbar with unread count, live via SSE | P3 |
| `/search` | All | Global search across creators (brand side), campaigns and deals, limited to what you can access | P7 |

## Admin

| Path | Who | What it does | Phase |
|---|---|---|---|
| `/admin` | AD | Metrics: users by role, GMV booked, paid / outstanding / overdue (tracked), live posts, deals by stage, AI usage and fallbacks, Karma economy, queue links | P1, P7 |
| `/admin/verification` | AD | Verify creators and brands | P1 |
| `/admin/insights` | AD | Review the latest export or screenshot per creator with flags and evidence; grant or revoke 90-day Verified badge | P7 |
| `/admin/karma` | AD | Karma integrity: owner / duplicate / velocity / ring flags (uphold = clawback + strike; dismiss = credit) and the random-audit queue (pass / fail) | P6 |
| `/admin/disputes` | AD | Open / resolved / rejected disputes; resolve with a note that goes to both parties (deal returns to its previous stage) | P7 |
| `/admin/users` | AD | Search users, suspend, ban, reactivate | P1 |
| `/admin/taxonomy` | AD | Niches, post types, TDS sections, GST config, Karma values and tier thresholds, misc config; featured campaigns/creators | P1 |
| `/admin/audit` | AD | Audit log (locks, invoices, disputes, Karma penalties, badge grants, DPDP actions…) | P1 |

## API endpoints (non-UI)

| Path | Purpose |
|---|---|
| `/api/auth/demo?email=` | Demo login (disabled in production unless `DEMO_LOGIN=1`) |
| `/api/auth/google`, `/api/auth/google/callback` | Google OAuth code flow |
| `/api/auth/logout` | Sign out (POST) |
| `/api/events` | Server-sent events stream per user |
| `/api/files/[id]` | Uploaded files (public media-kit assets open; others need a session) |
| `/api/invoices/[id]/pdf` | Invoice PDF (deal participants only) |
| `/api/ledger?creator=` | Ledger CSV |
| `/api/me/export` | DPDP data export (JSON) |
| `/api/cron` | Runs job sweeps; needs `Authorization: Bearer $CRON_SECRET` |
