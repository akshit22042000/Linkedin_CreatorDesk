# CreatorDesk

A two-sided marketplace for **LinkedIn influencer marketing in India**. Brands and agencies run campaigns and hire LinkedIn creators. Creators and their talent managers build media kits, apply, negotiate, deliver posts, raise GST-ready invoices and track payments. A peer-verified **Karma** system rewards genuine community engagement.

- **Payments are track-only.** CreatorDesk records invoices, payment status and UTRs; money moves directly between brand and creator.
- **No LinkedIn automation or scraping, anywhere.** Post URLs are opened by people; proof is a permalink or a screenshot.
- **Every insight number carries a trust label:** Self-reported → Screenshot → Analytics export → Verified (admin badge, 90 days).

See `PLAN.md` for architecture, data model, state machine and Karma rules, and `SCREENS.md` for every screen.

## Quick start

Requirements: Node 20+ (tested on Node 24). No database server is needed for local dev.

```bash
npm install
cp .env.example .env          # optional; everything has a dev default
npm run db:reset              # creates .data/pglite, runs migrations, seeds demo data
npm run dev                   # http://localhost:3000
```

Open `/login` and click any demo account (password for all: `demo1234`).

`npm run db:reset` needs the dev server stopped, because embedded PGlite allows one process at a time.

### Demo logins (`@demo.in`, password `demo1234`)

| Email | Role | Notes |
|---|---|---|
| `admin@demo.in` | Admin | All admin queues and metrics |
| `brand@demo.in` | Brand owner | PaisaPlus (fintech) |
| `brand2@demo.in` | Brand owner | Kitebyte Cloud (dev tools) |
| `brand3@demo.in` | Brand owner | TalentBridge (careers) |
| `brand.manager@demo.in` | Brand manager seat | PaisaPlus |
| `brand.viewer@demo.in` | Brand view-only seat | PaisaPlus (read-only everywhere) |
| `agency@demo.in` | Agency | Two client brands (Zestly Skincare, LearnLoop) |
| `client@demo.in` | Agency client viewer | Read-only access to Zestly |
| `creator@demo.in` | Creator | Aarav Sharma — deals in many stages, invoices, Karma queue with 3 pending proofs |
| `creator2@demo.in` … `creator25@demo.in` | Creators | 25 creators across niches, cities and Karma tiers |
| `manager@demo.in` | Talent manager | 4 managed creators plus 1 pending invite (`creator14@demo.in` can accept it in Settings) |

Public pages to try:
- A media kit: `/kit/aarav-sharma`
- The agency client report: `/share/demo-zestly-report`

### Seeded data

- 3 brands, plus 1 agency with 2 clients
- 25 creators, plus 1 talent manager with 4 creators
- 7 campaigns: 6 at different lifecycle stages plus 1 draft. Deals sit at every stage, including negotiations with counter-offers, drafts with compliance results, live posts, performance reports, invoices (paid, due and overdue), a dispute, ratings and off-platform deals.
- Karma posts, proofs (confirmed, pending and flagged), a ring flag, an audit item, and tiers from Bronze to Platinum

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server (runs migrations on start and starts the in-process job ticker) |
| `npm run build` / `npm start` | Production build and serve |
| `npm run check` | `typecheck` + `lint` + `test` |
| `npm test` | Vitest (60 tests; in-memory Postgres, AI disabled) |
| `npm run db:migrate` / `db:seed` / `db:reset` | Migrations, seed, wipe-and-reseed |
| `npm run db:generate` | Generate a new SQL migration from `src/server/db/schema.ts` |
| `npm run jobs` | Run all job sweeps once (payments, Karma, insights) |

## Environment variables

| Variable | Required | Default / notes |
|---|---|---|
| `DATABASE_URL` | prod | Empty means embedded PGlite at `.data/pglite`. Set a Postgres URL in production. |
| `ENCRYPTION_KEY` | prod | 32-byte base64 key for AES-256-GCM encryption of PAN, GSTIN, bank and UPI details (`openssl rand -base64 32`). Dev uses an insecure derived key and warns. **Changing it makes existing encrypted data unreadable.** |
| `APP_URL` | yes | Base URL for share links and the OAuth redirect |
| `ANTHROPIC_API_KEY` | no | Turns on AI features. Without it, every feature falls back to rule-based heuristics. |
| `AI_MODEL` | no | `claude-opus-5-5` |
| `AI_DISABLED` | no | `1` forces heuristics even if a key is set (used by tests) |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | no | Enables "Continue with Google" |
| `CRON_SECRET` | prod | Bearer token for `POST /api/cron` |
| `JOBS_IN_PROCESS` | no | `1` (default) runs job sweeps every minute inside the server. Set `0` and call `/api/cron` from a scheduler instead. |
| `DEMO_LOGIN` | no | One-click demo login is off when `NODE_ENV=production` unless this is `1` |
| `UPLOAD_DIR` | no | Upload directory, default `.data/uploads` |

Never commit `.env`; it is git-ignored. No keys are stored in the repo.

## AI features (`src/server/ai`)

All calls go through one module: Anthropic SDK, model from `AI_MODEL`, structured output validated with zod. Every call is logged to `ai_calls` with its feature, latency and fallback status (shown on `/admin`). If the key is missing, AI is disabled, the API errors or the model refuses, the feature returns a heuristic result labelled "rules".

| Feature | Where | Fallback |
|---|---|---|
| Brief → campaign fields (text or PDF) | Campaign builder | Keyword extraction |
| Draft compliance (key messages, CTA, tone) | Deal → Content | Rule checks always run (disclosure, hashtags, mentions, links, banned words, competitors); semantic checks fall back to keyword overlap |
| Screenshot → insight numbers (+ editing suspicion) | Insights, performance reports | Manual entry; the screenshot stays attached as evidence |
| Media-kit bio | Profile | Template |
| Match explanation and NL creator search | Marketplace, Discover | Weighted heuristic score, regex parser |
| Pitch writer and price suggestion | Apply, Negotiation | Templates, rate card and benchmark |
| Invoice autofill | Deal → Payments | Brand GSTIN state, payment terms, offer deliverables |

## How the main rules are enforced

- **One place changes deal stages:** `transition()` in `src/server/services/deals.ts`, validated by the table in `src/server/lifecycle.ts`. It uses optimistic concurrency, logs an activity with on-behalf attribution, notifies the other side and pushes an SSE event.
- **Permissions** live in `src/server/authz.ts` and the `Ctx` object built per request (`src/server/auth/ctx.ts`): org seats, client viewers and manager links. Pages call services, and services enforce access. Pages a user can't access return 404.
- **Tax maths** (`src/server/tax.ts`) is pure and in paise:
  - CGST+SGST for intra-state supply, IGST for inter-state, no GST for unregistered creators.
  - TDS is computed on the value before GST.
  - Invoice series are per creator per financial year.
  - Rates come from config tables, and the "verify with your CA" note is shown in the form and on the PDF.
- **Karma** (`src/server/karma/rules.ts` for the pure engine, `services/karma.ts` for the flow):
  - The engine covers costs, caps, similarity, velocity, auto-confirm, audits, strikes, decay, tiers, ring detection and the capped ranking boost.
  - Every balance change is a `karma_ledger` row.
  - Engagement metrics shown to brands come only from insight snapshots, never from Karma.

## Tests (`tests/`)

| File | Covers |
|---|---|
| `lifecycle.test.ts` | State-machine transitions, guards, dispute and return |
| `permissions.test.ts` | Org seats, viewers, agencies, managers, admin |
| `tax.test.ts` | GST intra/inter/unregistered, TDS on the pre-GST value, rounding, invoice numbering |
| `karma.test.ts`, `karma-flow.test.ts` | Earning, caps, duplicates, velocity, peer check, auto-confirm, audits, clawback, strikes and ban, decay, tiers |
| `parser.test.ts` | LinkedIn analytics export parser (CSV and XLSX fixtures) |
| `campaigns.test.ts`, `negotiation.test.ts`, `content.test.ts`, `money.test.ts`, `platform.test.ts` | End-to-end service flows from apply to rate, invoices and reminders, ledger, insights trust layers, manager links, share report, disputes, search scoping, DPDP export and erasure |

## Deploying

1. Provision Postgres and set `DATABASE_URL`, `ENCRYPTION_KEY`, `APP_URL` and `CRON_SECRET`, plus optionally `ANTHROPIC_API_KEY` and the Google credentials.
2. Run `npm run build && npm run db:migrate && npm start`. Migrations also run on boot.
3. With more than one instance, set `JOBS_IN_PROCESS=0` and call `POST /api/cron` every few minutes. The SSE bus is in-process (see Stubbed below).
4. **Do not run the seed in production.** Demo accounts share a known password.

## What is stubbed or simplified

| Area | Status |
|---|---|
| Payments / escrow | Track-only by design. `payments.payment_provider = 'manual'`; the `escrow_state` column exists but nothing uses it. |
| Monetisation | `plans`, `subscriptions`, `boosts` and `feature_flags` tables exist but are switched off. There is no billing UI. |
| Email | `ConsoleEmail` logs emails to the server console. Plug an SMTP or API provider into `src/server/notify.ts`. |
| WhatsApp | `WhatsAppStub` channel interface only (no BSP integration). |
| File storage | Local disk (`.data/uploads`) behind a `Storage` interface; no S3 adapter yet. `/api/files/[id]` lets any signed-in user fetch a non-public file if they have its unguessable ID. Per-file access control is a TODO. Invoice PDFs have their own access-checked route. |
| Realtime | In-process EventEmitter + SSE, so it works on a single instance only. Swap in Redis pub/sub to scale out. |
| Jobs | Idempotent sweeps on a ticker or `/api/cron`. The `jobs` table exists for queued work but is unused. |
| LinkedIn | No API integration by design. Live verification is the brand's manual click, performance numbers are creator-reported (screenshot or export), and Karma proofs are permalinks or screenshots checked by people. |
| AI | Built and type-checked against the Anthropic SDK, but no live key was available during development. The real-model path is untested; every heuristic fallback is tested. Screenshot reading needs AI, otherwise numbers are typed in. |
| Google sign-in | OAuth code flow implemented; not exercised against real Google credentials. |
| Invoice PDF | Uses standard PDF fonts, so amounts print as "Rs." (no ₹ glyph). No GST e-invoicing (IRN/QR). Tax rates are config defaults; verify with a CA. |
| Auth hardening | No login or signup rate limiting, email verification or password reset yet. |
| DPDP | Data export (payout identifiers masked) and erasure by anonymisation. There is no scheduled hard-purge job, and invoices are retained for tax law. Notification preferences UI is not built. |
| Manager commission | Calculated and shown; settlement is off-platform. |
| Brand verification | Admin toggle; no automated GSTIN lookup. |
