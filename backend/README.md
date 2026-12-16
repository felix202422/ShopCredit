# ShopCredit Backend

REST API for the ShopCredit frontend. Node.js + TypeScript + Express + PostgreSQL + Prisma.

**Status:** Phases 2–8 are implemented and the pre-deployment audit's blockers
are resolved: migration history is checked in, the frontend flows listed under
[Frontend connection](#frontend-connection) are API-backed, and deployment
configs (`render.yaml`, `.github/workflows/ci.yml`, `scripts/backup.sh`) are in
the repository root.

## Requirements

- Node.js 20+ (tested on Node 24)
- PostgreSQL 14+ (tested on PostgreSQL 18)

## Setup

```powershell
cd backend
npm ci
Copy-Item .env.example .env
# edit .env and set DATABASE_URL with your real PostgreSQL password
```

Create the database (once):

```powershell
psql -U postgres -h 127.0.0.1 -c "CREATE DATABASE shopcredit;"
```

## Database

```powershell
npm run prisma:generate     # generate the Prisma client
npm run prisma:push         # dev only: sync schema.prisma directly (no migration)
npm run prisma:migrate      # dev only: create/apply a migration interactively
npx prisma migrate deploy   # apply committed migrations (staging/production)
npm run prisma:studio       # browse the database in a GUI
npm run db:seed             # idempotent demo seed (shops, users, settings)
```

### Migration history

`prisma/migrations/` is checked in, starting with the `0001_init` baseline that
mirrors the schema as it stood when the history was established. Both the local
development database and `shopcredit_test` were baselined against it
(`migrate deploy` + `migrate resolve --applied 0001_init`), so `migrate status`
reports them up to date without any data loss.

- **Production / staging:** `npx prisma migrate deploy` (this is what
  `render.yaml` runs before start). It applies only unapplied migrations and
  never drops data.
- **Local development:** continue with `npm run prisma:push` while iterating on
  `schema.prisma`; when a schema change is final, create a reviewed migration
  with `npm run prisma:migrate` and commit it.
- Never run `prisma migrate reset` against a database that holds real or demo
  data you care about — it wipes every table.

> After changing `schema.prisma`, run `npm run prisma:push` (dev) and then
> restart `npm run dev` — nodemon does not watch `node_modules`, so a running
> server keeps the previously generated Prisma client until it restarts.

### Seed data

`npm run db:seed` creates 10 shops, 10 owners, 4 attendants, 1 admin, 1 demo
customer portal user, 26 shop-scoped customer records, 31 credit applications
(`APP-2041`–`APP-2071`, 8 pending — mirrors the frontend's demo data), 15 credit
accounts (`ACC-3041`–`ACC-3055` with repayment schedules, 17 repayments
`PAY-6001`–`PAY-6017` + allocations, 17 receipts `RCT-7001`–`RCT-7017`, and
repayment/receipt notifications; statuses are derived from the schedule (2 paid,
5 overdue). It also creates platform settings. All demo accounts share the
development-only password `shopcredit`:

| Role | Email |
|---|---|
| Admin | `admin@shopcredit.co.tz` |
| Shop owner | `owner@shopcredit.co.tz` |
| Attendant | `attendant@shopcredit.co.tz` |
| Customer | `customer@shopcredit.co.tz` |

## Running

```powershell
npm run dev                 # development, auto-reload (tsx + nodemon)
npm run build               # compile TypeScript to dist/
npm start                   # run the compiled build
```

Health check:

```powershell
Invoke-RestMethod http://127.0.0.1:4000/api/v1/health | ConvertTo-Json -Compress
# {"status":"ok","service":"shopcredit-api","db":"up","time":"..."}
```

## Testing

```powershell
npm test                    # vitest + supertest against shopcredit_test
```

Tests use `TEST_DATABASE_URL` when set; otherwise `tests/setup.ts` targets the
local `shopcredit_test` database. Each test resets its database tables. Never
point this variable at development data or a production database.

To initialize a local test database in PowerShell, set `DATABASE_URL` to that
database for the schema push, then set `TEST_DATABASE_URL` for the test run:

```powershell
$env:DATABASE_URL = "postgresql://postgres:YOUR_PASSWORD@127.0.0.1:5432/shopcredit_test?schema=public"
npm run prisma:push
Remove-Item Env:DATABASE_URL
$env:TEST_DATABASE_URL = "postgresql://postgres:YOUR_PASSWORD@127.0.0.1:5432/shopcredit_test?schema=public"
npm test
```

Tests raise rate limits to 10,000 requests via `NODE_ENV=test` (they are not
disabled, so the limiters themselves stay under test).

## Environment variables

| Variable | Purpose | Default |
|---|---|---|
| `NODE_ENV` | `development` \| `test` \| `production` | `development` |
| `PORT` | API port | `4000` |
| `DATABASE_URL` | PostgreSQL connection string | — (required) |
| `FRONTEND_ORIGIN` | Comma-separated allowed CORS origins | `http://127.0.0.1:4193` |
| `SESSION_TTL_HOURS` | Session lifetime | `168` (7 days) |
| `RESET_TOKEN_TTL_MINUTES` | Password-reset token lifetime | `15` |
| `DEV_RESET_TOKENS` | `true` echoes the reset token from `forgot-password` so the flow works without an email provider. **Forced off when `NODE_ENV=production`** | `false` |
| `ALLOW_PROD_SEED` | Must be `true` explicitly to let `db:seed` run with `NODE_ENV=production` (demo credentials must never reach a live database) | unset |

Never commit `.env`.

## Project structure

```text
backend/
├── prisma/
│   ├── schema.prisma        # relational data model; money fields use DECIMAL
│   └── seed.ts              # idempotent demo seed (npm run db:seed)
├── src/
│   ├── config/
│   │   ├── env.ts           # Zod-validated environment
│   │   └── prisma.ts        # Prisma client singleton
│   ├── lib/
│   │   ├── audit.ts         # shared audit-log writer
│   │   ├── password.ts      # bcryptjs hashing
│   │   ├── tokens.ts        # random tokens, SHA-256, constant-time compare
│   │   └── validation.ts    # shared Zod primitives + money() serializer
│   ├── middleware/
│   │   ├── auth.ts          # session, roles, shop scope, permissions, CSRF, origin
│   │   └── errorHandler.ts  # Central error handling, no internals leaked
│   ├── modules/
│   │   ├── accounts/         # credit accounts: issue, repayments and payments ledger
│   │   ├── admin/           # admin composition router
│   │   ├── applications/    # credit applications: submit, list, decide, cancel, issue
│   │   ├── auth/            # registration, login, sessions, passwords
│   │   ├── customers/       # shop-scoped customer CRUD
│   │   ├── notifications/   # role-scoped feed, unread counts, mark-read actions
│   │   ├── receipts/        # receipt ledger and scoped receipt detail
│   │   ├── reports/         # role-aware dashboard, monthly, aging and shop reports
│   │   └── shops/           # directory, profile, settings, dashboard, staff, moderation
│   ├── routes/
│   │   └── health.ts        # GET /api/v1/health
│   ├── app.ts               # Express app (helmet, CORS, cookies, rate limit)
│   └── server.ts            # Boot + graceful shutdown
├── tests/                   # vitest setup, shared helpers, focused API suites
├── .env.example
├── package.json
└── tsconfig.json
```

## API

Base prefix: `/api/v1`

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/health` | Liveness + database reachability |
| POST | `/api/v1/auth/login` | Sign in → user + CSRF token, sets session cookie |
| POST | `/api/v1/auth/logout` | Ends the session (CSRF required) |
| GET | `/api/v1/auth/me` | Current user, shop memberships, and session CSRF token |
| POST | `/api/v1/auth/register/shop` | Owner signup → user + PENDING shop |
| POST | `/api/v1/auth/register/customer` | Customer portal signup |
| POST | `/api/v1/auth/change-password` | Rotate password (CSRF required) |
| POST | `/api/v1/auth/forgot-password` | Issue reset token (dev: returned as `devToken` when `DEV_RESET_TOKENS=true`) |
| POST | `/api/v1/auth/reset-password` | Consume reset token, sign out all sessions |
| PATCH | `/api/v1/auth/me` | Self-service profile: name, phone, email, `notificationsEnabled` (CSRF) |
| POST | `/api/v1/contact` | Public contact form → admin inbox (rate-limited, no session) |
| GET | `/api/v1/shops` | Public directory: `q`, `category`, `city`, `sort`, `page`, `limit` + facets |
| GET | `/api/v1/shops/:id` | Shop detail (non-ACTIVE hidden from the public) |
| PATCH | `/api/v1/shops/:id` | Owner/admin profile update (CSRF) |
| GET | `/api/v1/shops/:id/dashboard` | Dashboard stats, recent applications, activity feed |
| GET/PATCH | `/api/v1/shops/:id/settings` | Credit terms + preferences (owner/admin, CSRF on write) |
| GET/POST | `/api/v1/shops/:id/staff` | List / invite attendants (owner/admin, CSRF on write) |
| PATCH/DELETE | `/api/v1/shops/:id/staff/:userId` | Deactivate/retune/remove an attendant |
| GET | `/api/v1/customers` | Shop-scoped customer list + stats (`X-Shop-Id` header) |
| POST | `/api/v1/customers` | Register a customer at the scoped shop |
| GET/PATCH | `/api/v1/customers/:id` | Customer detail / update (member-scoped) |
| GET | `/api/v1/applications` | Scoped list + `statusCounts` (`q`, `status`, `type`, `sort`, `page`, `limit`) |
| POST | `/api/v1/applications` | Submit — desk (`In shop`) or customer portal (CSRF) |
| GET | `/api/v1/applications/:id` | Application detail with items (scoped) |
| POST | `/api/v1/applications/:id/approve` | Approve a pending application (owner/admin, CSRF) |
| POST | `/api/v1/applications/:id/reject` | Reject with a required reason (owner/admin, CSRF) |
| POST | `/api/v1/applications/:id/cancel` | Withdraw a pending application (CSRF) |
| POST | `/api/v1/applications/:id/issue` | Issue an approved application → credit account + schedule (CSRF, `canIssueCredit`) |
| GET | `/api/v1/accounts` | Scoped list + `statusCounts` (`q`, `status`, `type`, `shopId`, `customerId`, `sort`, `page`, `limit`) |
| GET | `/api/v1/accounts/:id` | Account detail with schedule, items and payments (scoped) |
| POST | `/api/v1/accounts/:id/payments` | Record a repayment (CSRF, `canRecordRepayment`; 201, or 200 on idempotent replay) |
| POST | `/api/v1/accounts/:id/reminders` | Send an in-app payment reminder (CSRF, shop desk; honours the customer's notification preference) |
| GET | `/api/v1/payments` | Scoped payments ledger + `stats` (`q`, `method`, `accountId`, `customerId`, `shopId`, `sort`, `page`, `limit`) |
| GET | `/api/v1/receipts` | Paginated receipt ledger; customer, shop and admin scopes |
| GET | `/api/v1/receipts/:id` | Receipt detail with payment, account, customer and issuer |
| GET | `/api/v1/notifications` | Scoped notifications with `unreadCount`, pagination and `unreadOnly` |
| PATCH | `/api/v1/notifications/:id/read` | Mark one owned notification as read (CSRF) |
| POST | `/api/v1/notifications/read-all` | Mark all visible notifications as read (CSRF) |
| GET | `/api/v1/reports/dashboard` | Role-scoped summary, monthly trend and aging data (`months` 1–24) |
| GET | `/api/v1/reports/monthly` | Monthly credit issued, collected, application and payment totals |
| GET | `/api/v1/reports/aging` | Scoped outstanding balances by days past due |
| GET | `/api/v1/reports/shops` | Admin-only shop and category performance comparison |
| GET | `/api/v1/admin/shops` | Admin: all shops, status counts, filters |
| GET | `/api/v1/admin/shops/:id` | Admin: shop detail with owner, settings, counts |
| POST | `/api/v1/admin/shops/:id/status` | Approve / suspend / reactivate (CSRF) |
| GET | `/api/v1/admin/settings` | Admin: platform settings (defaults when unset) |
| PATCH | `/api/v1/admin/settings` | Admin: update platform settings (CSRF, audited) |
| GET | `/api/v1/admin/users` | Admin: platform user directory |
| PATCH | `/api/v1/admin/users/:id/status` | Admin: activate/deactivate a user (CSRF; kills sessions, blocks self/last-admin lockout) |
| GET | `/api/v1/admin/audit` | Admin: recent audit-log entries |
| GET | `/api/v1/admin/contact` | Admin: contact-form inbox (IP never exposed) |

### Authentication model

- **Sessions**: opaque random token in the HTTP-only `shopcredit.sid` cookie
  (SameSite=Lax, Secure in production, 7-day TTL). Only the SHA-256 hash is
  stored server-side.
- **CSRF**: synchronizer token — every state-changing authenticated request
  must echo the session's `csrfToken` in the `X-CSRF-Token` header.
- **Origin allow-list**: state-changing requests with an `Origin` header must
  match `FRONTEND_ORIGIN` (or the request's own host).
- **Roles**: `ADMIN`, `SHOP`, `ATTENDANT`, `CUSTOMER` (`requireRole`).
- **Tenant isolation**: `requireShopAccess` resolves `req.shopId` from the
  user's active `ShopMembership` and rejects any `x-shop-id` header naming a
  shop the user does not belong to (fails closed).
- **Rate limits**: 30 req/15 min under `/auth`, 10 sign-ins/15 min, 10
  contact messages/15 min per IP (all raised to 10,000 when
  `NODE_ENV=test`).

### Multi-tenant rules (Phase 3)

- **Scope resolution**: list routes use `requireShopAccess` (membership +
  optional `X-Shop-Id` header, rejected when it names a foreign shop); entity
  routes (`/shops/:id/*`, `/customers/:id`) re-check membership against the
  `:id` in the path, so a multi-shop owner can reach all of *their* shops and
  nothing else. Admins have platform scope (`req.shopId = null`).
- **Attendant permissions**: `requirePermission("canRegisterCustomer")` gates
  customer writes. Owners and admins always pass; attendants are blocked only
  when the membership explicitly sets the flag to `false`.
- **Owner-only**: shop profile, settings and staff management require the
  owner membership (or admin) — attendants get 403. Scope checks run *before*
  body validation.
- **Money**: stored as `DECIMAL`, accepted as JSON number or decimal string,
  and always serialized as a 2-dp string (`"1500.00"`) via `lib/validation.ts`
  `money()` — never a float.
- **Duplicate phones** are compared digits-only and are unique **per shop**
  (the same person can exist as a separate record at another shop).
- When a shop registers a customer with an email matching an existing customer
  portal account, the customer record is linked to that portal user if it is
  not already linked elsewhere.

### Credit applications (Phase 4)

- **Two submit channels**: shop desk users (owner/attendant, via `X-Shop-Id`)
  submit `channel: "In shop"` for any customer of their own shop; a customer
  portal login submits `channel: "Customer portal"` only for its **own** linked
  customer record at a named `shopId`. Platform admins cannot submit (403).
- **Validation**: goods amounts are computed server-side from the item lines
  using integer-cent math; cash amounts must not exceed `shop.maxLimit`; the
  term must sit within `shop.minTerm..maxTerm`; the shop must be `ACTIVE` and
  the customer must belong to it. `interestRate` is snapshotted from the shop's
  `defaultRate` at submission.
- **Decisions are owner-only**: approve/reject require the shop owner (or
  admin) — attendants are view-only and customers get 403. Reject requires a
  reason. Both write an audit entry and a customer notification. The tenant
  scope check runs *before* body validation (cross-tenant → 403, never 400).
- **Cancellation**: pending applications only — by their customer, the
  attendant who submitted them, or the shop owner/admin.
- **References**: sequential unique `APP-####` codes (seed base 2041), with a
  retry on collision.
- **Issuance** moved to Phase 5 (`POST /applications/:id/issue`).

### Credit accounts & repayments (Phase 5)

- **Issuance**: `POST /applications/:id/issue` (permission `canIssueCredit`)
  converts an `APPROVED` application into a `CreditAccount` in one transaction —
  copies the item lines, snapshots principal/rate/term, marks the application
  `DISBURSED` and writes an audit entry + customer notification. Flat interest:
  `interest = round(principal × rate% × term / 12)` (mirrors the frontend's
  `SC.finance.totalPayable`). Refs `ACC-####` (seed base 3041).
- **Schedule**: `termMonths` rows due monthly from the issue date;
  `monthly = round(total / term)` with the last installment absorbing the
  remainder so rows always sum exactly to `totalPayable`. `nextDueDate` is the
  earliest unpaid installment.
- **Repayment**: `POST /accounts/:id/payments` (permission
  `canRecordRepayment`) validates `0 < amount ≤ balance`, rejects future
  dates, then in **one transaction** writes the `Payment`, its
  `PaymentAllocation` (pro-rata `principal = round(amount × principal /
  total)`; the payment that settles the account takes the remaining principal),
  settles installments earliest-first, and updates the account balance/status.
  Refs `PAY-####` (seed base 6001).
- **Account status**: computed on payment writes and reconciled on reads —
  `balance ≤ 0 → PAID`, past-due `nextDueDate → OVERDUE`, else
  `amountPaid > 0 → PARTIALLY_PAID`, else `ACTIVE`.
- **Idempotency**: an optional `idempotencyKey` (unique column) makes retries
  safe — a replay returns **200** with `duplicate: true` and never applies
  twice; a concurrent race resolves to the same payment.
- **Scoping**: entity routes load the account first and prove membership (or
  ownership for customers, platform scope for admins) *before* body
  validation — cross-tenant is always 403, never 400. Customers only see
  their own accounts and payments; `shopId` on list routes is an admin-only
  platform filter.
- **Ledger stats**: `GET /payments` returns `stats.collectedTotal`,
  `collectedMonth`, `count` and per-method totals; `GET /accounts` returns
  `statusCounts`.

### Receipts, notifications & reports (Phase 6)

- **Receipts**: each repayment creates one `RCT-####` receipt in the same
  transaction as the payment, allocation, installment updates and account
  balance. It records amount, method, balance after payment, shop, customer and
  issuer. Payment retries reuse the original receipt. The seed produces stable
  `RCT-7001`–`RCT-7017` receipts for all 17 seeded repayments.
- **Notifications**: repayment events notify the customer that payment was
  received and the receipt is ready, and notify the shop. Feed reads and
  mark-read actions are scoped to the signed-in customer, shop membership or
  admin; write actions require CSRF protection.
- **Reports**: role-scoped dashboard and monthly endpoints expose summary
  metrics, monthly activity and aging buckets. Admin shop reports include
  per-shop and category totals. Money is serialized as two-decimal TZS strings.

## Frontend connection

The plain HTML/CSS/JS frontend uses `assets/js/core/api.js` with
`fetch(..., { credentials: "include" })` for authentication, applications,
accounts, payments, receipts, notifications, and dashboard data. Business
records are held in memory for rendering, not persisted in browser LocalStorage.
The session is an HTTP-only cookie; `/auth/me` returns the session CSRF token for
use in memory on each page load. LocalStorage is reserved for interface
preferences such as the sidebar and cookie consent.

The API client defaults to `http://<frontend-host>:4000/api/v1` on localhost
and `/api/v1` on other hosts. Set `window.SC_API_BASE_URL` before the frontend
scripts load to override it. Credentialed requests require the exact frontend
origin to be included in `FRONTEND_ORIGIN`. For local QA, run
`python tools/serve-qa.py 4193`; the example configuration allows both
`http://127.0.0.1:4193` and `http://localhost:4193`. The tunnel preview
(`python tools/serve-tunnel.py 4194`) proxies `/api/v1` to the backend on the
same origin, so it also works as long as its URL is listed in
`FRONTEND_ORIGIN`.

### Previously-gapped flows — now API-backed

- **Customer self-service profile** → `PATCH /auth/me` (name, phone, email,
  notification preference), used by the profile and account-settings screens.
- **Platform settings & user administration** → `GET/PATCH /admin/settings`,
  `GET /admin/users`, `PATCH /admin/users/:id/status`, `GET /admin/audit`.
- **Payment reminders** → `POST /accounts/:id/reminders` (shop desk only;
  refuses settled accounts and customers who turned notifications off).
- **Contact form** → `POST /contact` stores messages; admins read them at
  `GET /admin/contact`.
- **Password reset UI** → the login page runs the two-step forgot → reset flow.

### Remaining production consideration

- **Reset-token delivery**: without an email provider, `forgot-password`
  cannot send mail. In development/tests `DEV_RESET_TOKENS=true` echoes the
  token so the flow is completable; in production the endpoint answers
  neutrally and the user cannot finish a reset until an email provider (or an
  admin-driven reset) is wired up. Plan this before launch.
- The admin "Download JSON snapshot" exports only records loaded in the
  browser session — it is **not** a database backup. Real backups use
  `scripts/backup.sh` (see [`docs/BACKUPS.md`](../docs/BACKUPS.md)).

## Deployment

Repository-root files drive deployment:

| File | Purpose |
|---|---|
| `render.yaml` | **One** web service: the API also serves the static frontend (`migrate deploy` then `node dist/server.js`), plus managed Postgres |
| `.github/workflows/ci.yml` | Typecheck + tests against a Postgres service, build, and frontend JS syntax checks on every push/PR |
| `scripts/backup.sh` | `pg_dump` with verification and rotation; runbook in `docs/BACKUPS.md` |
| `backend/.env.example` | Every supported variable with safe defaults |

### Single-origin serving

`src/middleware/staticFrontend.ts` makes Express serve the plain-HTML site
from the repository root, so the site and API share one origin — required for
the `SameSite=Lax` session cookie (a split-domain setup would silently drop it
on navigation). It is an **allow-list**: `assets/`, the four console folders,
root-level `*.html`/icons, and a designed `404.html`; `backend/`, `.env`,
`.git`, `docs/` and `scripts/` are never reachable. Helmet's CSP is relaxed
only for the CDN origins the pages actually use (bootstrap, chart.js,
font-awesome, Google Fonts).

Release checklist:

1. `npm ci && npx prisma generate && npm run typecheck && npm test && npm run build`
2. `npx prisma migrate deploy` against the target database.
3. Set `NODE_ENV=production`, a real `DATABASE_URL`, and `FRONTEND_ORIGIN` to
   the site's own URL. HTTPS is required for the `Secure` cookie.
4. Do **not** set `DEV_RESET_TOKENS` or `ALLOW_PROD_SEED` in production (both
   are neutralised/refused anyway).
5. Verify `GET /api/v1/health` **and** `GET /` (the home page), then sign in
   and exercise a full credit lifecycle before inviting users.

## Handoff checklist

- [x] Prisma migration history checked in (`0001_init` baseline) and applied
      to dev + test databases.
- [x] Frontend flows (profile, settings, users, reminders, contact, reset UI)
      wired to backend APIs.
- [x] Deployment configs: `render.yaml`, CI workflow, backup script + runbook.
- [ ] Choose a hosting provider and set real `FRONTEND_ORIGIN` / HTTPS values
      in its environment (configs are provided, values are site-specific).
- [ ] Wire an email provider for password-reset delivery (see
      [Frontend connection](#frontend-connection)).
- [ ] Schedule `scripts/backup.sh` and test a restore.
- [ ] Configure operational monitoring/alerting for the API host.
