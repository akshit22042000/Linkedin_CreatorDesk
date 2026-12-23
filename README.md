# CreatorDesk

A two-sided marketplace for **LinkedIn influencer marketing in India**. Brands and agencies run campaigns and hire LinkedIn creators. Creators and their talent managers build media kits, apply, negotiate, deliver posts, raise GST-ready invoices and track payments. A peer-verified **Karma** system rewards genuine community engagement.

- **Payments are track-only.** CreatorDesk records invoices, payment status and UTRs; money moves directly between brand and creator.
- **No LinkedIn automation or scraping, anywhere.** Post URLs are opened by people; proof is a permalink or a screenshot.
- **Every insight number carries a trust label:** Self-reported → Screenshot → Analytics export → Verified (admin badge, 90 days).

See `PLAN.md` for architecture, data model, state machine and Karma rules, and `SCREENS.md` for every screen.

## Layout

| Folder | What it is | Hosted on |
|---|---|---|
| `frontend/` | Next.js app: pages and components. No database access. | Vercel |
| `backend/` | Node API (Hono): business logic, database, files, PDFs, sign-in, jobs. | Render |
| (database) | Postgres, or an embedded one for local use. | Neon |

Each folder is a separate npm project. How they talk:

- The Next.js server calls the backend at `/rpc/*` with a shared secret (`INTERNAL_API_KEY`) and the visitor's session cookie.
- The browser only talks to the frontend's domain. `/api/*` and `/kit/:slug/pdf` are proxied to the backend by `frontend/next.config.ts`, so the login cookie stays on one domain.
- File uploads are the exception: they go from the browser straight to the backend with a short-lived ticket, because Vercel rejects requests over 4.5 MB.
- `backend/src/shared` holds code both sides need (formatting, tax maths, labels). `npm run contract` in `backend/` copies it to `frontend/src/shared` and regenerates the API types in `frontend/src/api/contract.d.ts`. Run it after changing shared code or what a page or action returns. Don't edit the copies.

## Quick start

Requirements: Node 22+ (tested on Node 26). No database server and no `.env` files are needed for local development.

First time only:

```bash
cd backend && npm install && npm run db:reset
```

```bash
cd frontend && npm install
```

`db:reset` wipes the local database and loads demo data. The backend must be stopped while it runs, because the embedded database allows one process at a time.

Then, in two terminals:

```bash
cd backend && npm run dev
```

```bash
cd frontend && npm run dev
```

Open http://localhost:3000/login and click any demo account (password for all: `demo1234`). The backend runs on port 4000.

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

In `backend/`:

| Command | What it does |
|---|---|
| `npm run dev` | API on port 4000, restarts on changes, runs migrations and the job ticker |
| `npm run build` / `npm start` | Production build and serve |
| `npm run check` | `typecheck` + `lint` + `contract:check` + `test` |
| `npm test` | Vitest (in-memory Postgres, AI disabled) |
| `npm run db:migrate` / `db:seed` / `db:reset` | Migrations, demo data, wipe local data and reseed |
| `npm run db:bootstrap -- you@example.com` | Real database: lists and settings only, and makes an existing account an admin |
| `npm run db:generate` | Generate a new SQL migration from `src/server/db/schema.ts` |
| `npm run contract` | Update the frontend's copy of shared code and API types |
| `npm run jobs` | Run all job sweeps once (payments, Karma, insights) |

In `frontend/`: `npm run dev`, `npm run build`, `npm start`, `npm run check` (`typecheck` + `lint`).

## Environment variables

Frontend (`frontend/.env.example`):

| Variable | Required | Default / notes |
|---|---|---|
| `BACKEND_URL` | prod | Backend URL, default `http://localhost:4000`. Read at build time, so redeploy after changing it. |
| `INTERNAL_API_KEY` | prod | Same value as in the backend |

Backend (`backend/.env.example` has the full list, including email, storage and WhatsApp):

| Variable | Required | Default / notes |
|---|---|---|
| `DATABASE_URL` | prod | Empty means embedded PGlite at `backend/.data/pglite`. Set the Neon URL in production. |
| `ENCRYPTION_KEY` | prod | 32-byte base64 key for AES-256-GCM encryption of PAN, GSTIN, bank and UPI details (`openssl rand -base64 32`). Dev uses an insecure derived key and warns. **Changing it makes existing encrypted data unreadable.** |
| `INTERNAL_API_KEY` | prod | Shared secret with the frontend (`openssl rand -hex 32`) |
| `APP_URL` | prod | Public URL of the **frontend**: share links, OAuth redirects, and the only site allowed to upload |
| `ANTHROPIC_API_KEY` | no | Turns on AI features. Without it, every feature falls back to rule-based heuristics. |
| `AI_MODEL` | no | `claude-opus-5-5` |
| `AI_DISABLED` | no | `1` forces heuristics even if a key is set (used by tests) |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | no | Enables "Continue with Google" |
| `CRON_SECRET` | prod | Bearer token for `POST /api/cron` |
| `JOBS_IN_PROCESS` | no | `1` (default) runs job sweeps every minute inside the server. Set `0` and call `/api/cron` from a scheduler instead. |
| `DEMO_LOGIN` | no | One-click demo login is off when `NODE_ENV=production` unless this is `1` |
| `UPLOAD_DIR` | no | Upload directory, default `.data/uploads`. Set `S3_BUCKET` etc. instead on hosts with a temporary disk. |

Never commit `.env` or `.env.local`; they are git-ignored. No keys are stored in the repo.

## AI features (`backend/src/server/ai`)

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

- **One place changes deal stages:** `transition()` in `backend/src/server/services/deals.ts`, validated by the table in `backend/src/shared/lifecycle.ts`. It uses optimistic concurrency, logs an activity with on-behalf attribution, notifies the other side and pushes an SSE event.
- **Permissions** live in `backend/src/server/authz.ts` and the `Ctx` object built per request (`backend/src/server/auth/ctx.ts`): org seats, client viewers and manager links. Pages call services, and services enforce access. Pages a user can't access return 404.
- **Tax maths** (`backend/src/shared/tax.ts`) is pure and in paise:
  - CGST+SGST for intra-state supply, IGST for inter-state, no GST for unregistered creators.
  - TDS is computed on the value before GST.
  - Invoice series are per creator per financial year.
  - Rates come from config tables, and the "verify with your CA" note is shown in the form and on the PDF.
- **Karma** (`backend/src/server/karma/rules.ts` for the pure engine, `services/karma.ts` for the flow):
  - The engine covers costs, caps, similarity, velocity, auto-confirm, audits, strikes, decay, tiers, ring detection and the capped ranking boost.
  - Every balance change is a `karma_ledger` row.
  - Engagement metrics shown to brands come only from insight snapshots, never from Karma.

## Tests (`backend/tests/`)

| File | Covers |
|---|---|
| `lifecycle.test.ts` | State-machine transitions, guards, dispute and return |
| `permissions.test.ts` | Org seats, viewers, agencies, managers, admin |
| `tax.test.ts` | GST intra/inter/unregistered, TDS on the pre-GST value, rounding, invoice numbering |
| `karma.test.ts`, `karma-flow.test.ts` | Earning, caps, duplicates, velocity, peer check, auto-confirm, audits, clawback, strikes and ban, decay, tiers |
| `parser.test.ts` | LinkedIn analytics export parser (CSV and XLSX fixtures) |
| `campaigns.test.ts`, `negotiation.test.ts`, `content.test.ts`, `money.test.ts`, `platform.test.ts` | End-to-end service flows from apply to rate, invoices and reminders, ledger, insights trust layers, manager links, share report, disputes, search scoping, DPDP export and erasure |

## Deploying (Neon + Render + Vercel)

Pick Singapore for all three; it is the closest region to India they share.

1. **Neon:** create a project and copy the **pooled** connection string (host contains `-pooler`).
2. **Render:** New → Blueprint → this repo. It reads `render.yaml` and asks for:
   - `DATABASE_URL`: the Neon string
   - `INTERNAL_API_KEY`, `CRON_SECRET`: two different values from `openssl rand -hex 32`
   - `ENCRYPTION_KEY`: `openssl rand -base64 32`. Keep a copy somewhere safe: without it, stored PAN and bank details can't be read.
   - `APP_URL`: your Vercel address. Use a guess such as `https://creatordesk.vercel.app` and correct it in step 4.
   - `S3_*`: a private Cloudflare R2 (or other S3) bucket. If left empty the app works, but uploaded files disappear on every restart.
3. **Vercel:** import this repo, set **Root Directory** to `frontend`, and add `BACKEND_URL` (the Render URL) and `INTERNAL_API_KEY` (same as Render).
4. Set `APP_URL` on Render to the final Vercel address, no trailing slash.
5. Load the lists and settings from your computer, then sign up on the site and make yourself admin:

   ```bash
   cd backend && DATABASE_URL='<neon url>' npm run db:bootstrap
   ```

   ```bash
   cd backend && DATABASE_URL='<neon url>' npm run db:bootstrap -- you@example.com
   ```

6. **Scheduled jobs:** have an external scheduler (e.g. cron-job.org) request `https://<render url>/api/cron` with the header `Authorization: Bearer <CRON_SECRET>`, at minutes 0 and 2 of every hour. The first request wakes a sleeping free instance and may time out; the second does the work. Running twice is harmless.

Good to know:

- Free Render instances sleep after 15 idle minutes, so the first page after that takes about a minute.
- Migrations run whenever the backend starts.
- Run one backend instance only: live updates are sent from memory (see below).
- Uploads work only from the exact `APP_URL` site, so not from Vercel preview deployments.
- **Don't load demo data into a real site.** Demo accounts, including an admin, share a public password. For a demo-only site: `SEED_DEMO=1 npm run db:seed` and `DEMO_LOGIN=1`.

## What is stubbed or simplified

| Area | Status |
|---|---|
| Payments / escrow | Track-only by design. `payments.payment_provider = 'manual'`; the `escrow_state` column exists but nothing uses it. |
| Monetisation | `plans`, `subscriptions`, `boosts` and `feature_flags` tables exist but are switched off. There is no billing UI. |
| Email | Sent through Resend when `RESEND_API_KEY` is set (`backend/src/server/email.ts`); otherwise printed to the server console. Each user chooses which categories reach their inbox. |
| WhatsApp | Meta WhatsApp Cloud API channel, enabled by `WHATSAPP_TOKEN` + `WHATSAPP_PHONE_NUMBER_ID`. Needs a Meta-approved template (`creatordesk_update`, params: title, link). Opt-in per user and category. Not exercised against a live Meta account. |
| File storage | Local disk (`backend/.data/uploads`) by default; S3-compatible bucket (AWS S3, Cloudflare R2, MinIO) when `S3_BUCKET` is set. Private files are checked per request (`backend/src/server/file-access.ts`): owner, teammates, the creator's manager, deal counterparties, campaign-brief visibility, Karma post owners, admins. The S3 path is not exercised against a live bucket. |
| Realtime | In-process EventEmitter + SSE, so it works on a single instance only. Swap in Redis pub/sub to scale out. |
| Jobs | Idempotent sweeps on a ticker or `/api/cron`. The `jobs` table exists for queued work but is unused. |
| LinkedIn | No API integration by design. Live verification is the brand's manual click, performance numbers are creator-reported (screenshot or export), and Karma proofs are permalinks or screenshots checked by people. |
| AI | Built and type-checked against the Anthropic SDK, but no live key was available during development. The real-model path is untested; every heuristic fallback is tested. Screenshot reading needs AI, otherwise numbers are typed in. |
| Google / LinkedIn sign-in | Google OAuth and LinkedIn's official "Sign In with LinkedIn using OpenID Connect" (sign-in, sign-up, and connecting LinkedIn to an existing account). Neither has been exercised against real credentials. LinkedIn OIDC proves account ownership; it does not expose the profile URL, so the URL itself stays self-declared. |
| Invoice PDF | Embeds Noto Sans (`backend/assets/fonts`, OFL) so ₹ prints. GST e-invoicing is manual: the creator registers the invoice on the IRP and pastes IRN, ack no. and signed QR, which print on the PDF with a QR code. No direct IRP/GSP API integration. TDS is never applied unless the creator picks a section. Tax rates are config defaults; verify with a CA. |
| Auth hardening | Login limited to 5 failures per email and 30 attempts per IP per 15 min; sign-up 10 per IP per hour (DB-backed). Password reset (1-hour single-use links, signs out all sessions) and email verification (3-day links). No 2FA yet. |
| DPDP | Data export (payout identifiers masked) and erasure by anonymisation. There is no scheduled hard-purge job, and invoices are retained for tax law. Notification preferences are in Settings. |
| Agreement e-sign | Both sides click "I agree" (timestamp + IP logged). Either side can also attach a copy signed in any e-sign service (e.g. Aadhaar eSign); there is no direct e-sign provider API integration. |
| Referrals | Personal invite links with a list of who joined. No rewards by design. |
| Manager commission | Calculated and shown; settlement is off-platform. |
| Brand verification | Admin toggle. GSTINs are validated offline (format, state code, official check digit, and for creators the embedded PAN); there is no live GST-portal lookup. |
