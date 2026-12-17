# ShopCredit — credit infrastructure for local commerce

[![Node](https://img.shields.io/badge/Node.js-20%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Express](https://img.shields.io/badge/Express-4-000000?logo=express&logoColor=white)](https://expressjs.com)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-18-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org)
[![Prisma](https://img.shields.io/badge/Prisma-6-2D3748?logo=prisma&logoColor=white)](https://www.prisma.io)
[![Tests](https://img.shields.io/badge/tests-163%20passed-brightgreen)](backend/README.md)
[![CI](https://github.com/felix202422/ShopCredit/actions/workflows/ci.yml/badge.svg)](https://github.com/felix202422/ShopCredit/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Contributions welcome](https://img.shields.io/badge/contributions-welcome-brightgreen.svg)](CONTRIBUTING.md)

ShopCredit is a full-stack credit platform for shops in Tanzania. A plain
HTML/CSS/JavaScript frontend (59 pages, no framework, no bundler) talks to a
Node.js + TypeScript + Express REST API backed by PostgreSQL through Prisma.
Goods credit and cash loans are tracked as **separate products end to end**,
money is stored as exact decimals (never floats), and every shop's data is
isolated from every other shop at the API level.

```text
Browser (vanilla ES6, Bootstrap 5.3.3)
   │  fetch + HTTP-only session cookie + CSRF header
   ▼
Express API  /api/v1  (TypeScript, Zod validation, role & tenant guards)
   ▼
PostgreSQL   (Prisma ORM, DECIMAL money, audit log, notifications)
```

---

## 1. User roles — who can do what

ShopCredit has **four roles**. The role decides which console you see, which
pages exist in your sidebar, and — enforced by the backend, not just hidden in
the UI — which API calls you are allowed to make.

### 🛡️ Platform administrator (`ADMIN`)

*Console: `admin/dashboard.html` · Demo login: `admin@shopcredit.co.tz`*

Runs the whole marketplace. An admin:

- **Approves, suspends and reactivates shops** — new shops start `pending`
  and cannot sign in until approved (when "require shop approval" is on).
- Sees **platform-wide reports**: every shop's performance, category
  comparisons, aging of outstanding debt across the platform.
- Reads the **full audit trail** (logins, decisions, repayments, settings
  changes) and the platform activity feed.
- Manages **platform settings**: whether new registrations are allowed,
  whether shops need approval, maintenance mode, default interest rate and
  credit limits.
- **Cannot** submit credit applications (that is a shop/customer action) and
  does not belong to any shop — admin scope is platform-wide, never tenant data
  by default.

### 🏪 Shop owner (`SHOP`)

*Console: `shop/dashboard.html` · Demo login: `owner@shopcredit.co.tz`*

Runs one or more shops. A shop owner:

- **Registers their shop** (then waits for admin approval) and edits the shop
  profile, credit terms (interest rate, max limit, min/max term) and
  preferences.
- **Manages attendants**: invite staff, tune each attendant's permissions
  (`canIssueCredit`, `canRecordRepayment`, `canRegisterCustomer`), deactivate
  or remove them.
- **Registers customers** for their shop and maintains their records.
- **Decides on credit applications** — approve or reject (a rejection must
  include a reason). This is owner-only; attendants can submit but not decide.
- **Issues approved credit** into a credit account with a repayment schedule,
  **records repayments**, and views/reprints receipts.
- Sees their **own shop's dashboard, reports, ledger and notifications** —
  never another shop's data (the API rejects cross-tenant requests with 403).

### 👤 Attendant (`ATTENDANT`)

*Console: `attendant/dashboard.html` · Demo login: `attendant@shopcredit.co.tz`*

Shop staff working the counter. An attendant:

- **Submits credit applications** for customers of their shop (desk channel),
  and can cancel ones they submitted while still pending.
- **Registers customers**, if the owner granted `canRegisterCustomer`.
- **Records repayments** and **issues credit**, but only if the owner granted
  `canRecordRepayment` / `canIssueCredit` (the demo attendant has these off to
  demonstrate the restriction).
- **Cannot approve or reject applications** — decisions are reserved for the
  owner. View-only on decisions.
- Sees only their own shop's data; cannot touch shop settings, staff or
  profile (owner-only, 403).

### 🧾 Customer (`CUSTOMER`)

*Console: `customer/dashboard.html` · Demo login: `customer@shopcredit.co.tz`*

The end borrower with a portal account. A customer:

- **Registers** a portal account and **applies for credit** at a specific shop
  — goods credit (itemised) or cash loan, only for their **own** linked
  customer record.
- **Tracks their own applications**: sees approved/rejected status and reason,
  and can withdraw a pending application.
- **Views their own credit accounts**, repayment schedules, balances and
  payment history — never anyone else's (customer scope is enforced
  server-side).
- **Views and prints their receipts** and reads their notifications.
- **Cannot** see shop-wide lists, other customers, reports, or approve
  anything.

### Role comparison

| Capability | Admin | Shop owner | Attendant | Customer |
|---|:---:|:---:|:---:|:---:|
| Approve / suspend shops | ✅ | — | — | — |
| Platform-wide reports & audit trail | ✅ | — | — | — |
| Platform settings | ✅ | — | — | — |
| Edit shop profile & credit terms | ✅ | ✅ own shops | — | — |
| Invite / manage attendants | ✅ | ✅ own shops | — | — |
| Register shop customers | ✅ | ✅ | ✅ if permitted | — |
| Submit credit application | — | ✅ (desk) | ✅ (desk) | ✅ (own, portal) |
| Approve / reject application | ✅ | ✅ own shops | — | — |
| Issue approved credit | ✅ | ✅ | ✅ if permitted | — |
| Record repayment | ✅ | ✅ | ✅ if permitted | — |
| View receipts | all | own shop | own shop | own |
| View notifications | platform | own shop | own shop | own |

> **How it's enforced:** every API request passes through middleware that
> resolves the session, role, shop membership and permission flags
> (`requireRole`, `requireShopAccess`, `requirePermission`). A cross-tenant id
> in the path returns **403 before the request body is even validated**, so a
> shop can never read or write another shop's rows by guessing IDs.

---

## 2. Run it

### Prerequisites

- **Node.js 20+** and **PostgreSQL 14+**
- Python 3 (only for the optional QA static server)

### Step 1 — start the API

```bash
cd backend
npm ci
cp .env.example .env        # Windows: copy .env.example .env
# edit .env → set DATABASE_URL with your PostgreSQL password
npm run prisma:push         # create tables
npm run db:seed             # demo shops, users, applications, accounts
npm run dev                 # http://127.0.0.1:4000
```

Health check: `http://127.0.0.1:4000/api/v1/health`

### Step 2 — open the site

The API also serves the frontend, so there is only one origin to open:

**<http://127.0.0.1:4000/>** — public pages, login and all four consoles are on
that same origin, which is also what keeps the `SameSite=Lax` session cookie
working.

#### Alternative: serve the frontend separately

Useful when you want a clean origin per port (each port then starts from a
fresh dataset) or are testing CORS:

```bash
# from the repository root
python -m http.server 8000
# or: npx serve .
# or the QA server with the CORS origin the backend expects:
python tools/serve-qa.py 4193
```

Open the origin listed in the backend's `FRONTEND_ORIGIN` (by default
`http://127.0.0.1:4193`). The API client defaults to
`http://<frontend-host>:4000/api/v1`; set `window.SC_API_BASE_URL` before the
scripts load to point elsewhere.

> Opening `index.html` directly with `file://` shows the public pages, but
> authenticated consoles need HTTP + the running API.

### Deployment

Deployment configs live at the repository root:

| File | Purpose |
| --- | --- |
| [`render.yaml`](render.yaml) | One web service — the Express API **also serves the static frontend** (build → `prisma migrate deploy` → `node dist/server.js`) — plus managed PostgreSQL |
| [`.github/workflows/ci.yml`](.github/workflows/ci.yml) | Typecheck + full test suite against a Postgres service, backend build, and a syntax check of every frontend JS file on each push/PR |
| [`scripts/backup.sh`](scripts/backup.sh) | `pg_dump` with verification and rotation — runbook in [`docs/BACKUPS.md`](docs/BACKUPS.md) |
| [`backend/.env.example`](backend/.env.example) | Every supported environment variable with safe defaults |

Production checklist:

1. **Single origin**: the API also serves the site (`backend/src/middleware/staticFrontend.ts`), so one URL carries both — this is what keeps the
   `SameSite=Lax` session cookie working. Do not split the site and API onto
   two domains without also revisiting the cookie's `SameSite` policy.
2. `NODE_ENV=production`, a real `DATABASE_URL`, and `FRONTEND_ORIGIN` set to
   the site's own URL — sessions require HTTPS (`Secure` cookie).
3. Schema is applied with `npx prisma migrate deploy` (never `migrate reset`).
4. Never run `npm run db:seed` in production: the seed refuses when
   `NODE_ENV=production` unless `ALLOW_PROD_SEED=true`, because it creates the
   demo accounts documented in §3.
5. `DEV_RESET_TOKENS` must stay off in production (it is forced off
   automatically) — password-reset delivery needs an email provider.
6. Schedule `scripts/backup.sh` and rehearse a restore from
   [`docs/BACKUPS.md`](docs/BACKUPS.md).
7. Verify `GET /api/v1/health` and `GET /` (the home page), then sign in and
   run one full credit lifecycle (apply → approve → issue → repay → receipt)
   before inviting users.

---

## 3. Sign-in credentials

> **Keep this section as your reference whenever you need to enter the site.**
> Every account below is created by `npm run db:seed` and shares the same
> development-only password: **`shopcredit`** — type the email and password
> manually on the [login page](login.html) (there are no shortcut buttons).

| Role | Email | Password | Name | Console (after sign-in) |
| --- | --- | --- | --- | --- |
| **Administrator** | `admin@shopcredit.co.tz` | `shopcredit` | Peter Okafor | `admin/dashboard.html` |
| **Shop owner** | `owner@shopcredit.co.tz` | `shopcredit` | Amina Yusuf | `shop/dashboard.html` |
| **Attendant** | `attendant@shopcredit.co.tz` | `shopcredit` | Grace Njeri | `attendant/dashboard.html` |
| **Customer** | `customer@shopcredit.co.tz` | `shopcredit` | Daniel Mwangi | `customer/dashboard.html` |

**Which account to use for what:**

- **Administrator** — platform control: approve/suspend shops, platform
  reports, activity logs, system settings.
- **Shop owner** — the main shop console: approve/reject applications, issue
  credit, record repayments, manage attendants, reports, receipts.
- **Attendant** — counter work only: submit applications, register customers.
  Credit issuance and repayment recording are **switched off** for this
  account on purpose, so you can see permission denials.
- **Customer** — borrower portal: apply for credit, track own applications,
  own accounts, repayments and receipts.

Additional seeded logins (same password): `grace.bello@shopcredit.co.tz`
(second-shop owner) and `mercy.wanjiku@shopcredit.co.tz` (attendant without
`canIssueCredit`).

> These accounts, passwords and the seed data exist **for local development
> only**. Never seed a production database with them. If sign-in is ever
> refused, re-run `npm run db:seed` inside `backend/` — it is idempotent and
> restores all four accounts above.

---

## 4. The credit lifecycle

1. **Apply** — a customer applies through the portal, or an attendant/owner
   submits at the desk. The server computes goods totals from item lines,
   enforces the shop's limit and term range, and snapshots the interest rate.
2. **Decide** — the shop owner approves, or rejects with a reason. The
   customer gets an in-app notification; the decision is written to the audit
   log.
3. **Issue** — the owner converts an approved application into a credit
   account in one transaction: items, principal, rate, term, a monthly
   repayment schedule (last installment absorbs the rounding remainder), and
   `DISBURSED` status on the application.
4. **Repay** — staff record a repayment (full, partial or custom). In one
   transaction the API writes the payment, splits it pro-rata into
   principal/interest, settles installments earliest-first, updates the
   balance/status, **issues a numbered receipt**, and notifies both the
   customer and the shop. Retries with an idempotency key can never double-post.
5. **Report** — dashboards, monthly trends and aging buckets are computed
   server-side per role; receipts and statements are printable.

Overdue accounts are flagged automatically from the schedule; account status
is derived (`ACTIVE → PARTIALLY_PAID → OVERDUE → PAID`), never hand-edited.

---

## 5. What's inside

**Public site (9 pages)** — `index`, `about`, `features`, `how-it-works`,
`platform-overview`, `contact`, `login`, `register-customer`, `register-shop`.

**Shop owner console (18 pages)** — dashboard, reports, applications,
application details, credit accounts, credit details, goods credit, cash
loans, repayments, payment details, overdue accounts, receipts, customers,
customer details, attendants, shop profile, settings, notifications.

**Customer portal (12 pages)** — dashboard, applications, application details,
apply for credit, credit accounts, credit details, repayments, receipts, shop
directory, shop details, notifications, profile.

**Attendant console (7 pages)** — dashboard, issue credit, repayments,
transactions, customers, notifications, settings.

**Platform control (9 pages)** — dashboard, reports, shops, users, activity
logs, settings, shop details, notifications, profile.

### Platform policy switches (Admin → Settings)

| Switch | Effect |
| --- | --- |
| Allow new registrations | When off, both public registration forms refuse submissions. |
| Require shop approval | New shops are created `pending`; the owner cannot sign in until an admin approves. |
| Maintenance mode | Blocks sign-in for merchants, attendants and customers. Administrators keep access. |
| Default rate / max credit limit | Seed the terms offered at registration. |

### Shell & interaction details

- Horizontal navbar on public pages; fixed collapsible sidebar on
  authenticated pages — icon-only with tooltips, persisted, slide-in drawer
  with overlay on mobile.
- `Ctrl/⌘ + K` command palette searches every page in your role.
- Scroll reveal, motion and hover effects all respect
  `prefers-reduced-motion: reduce`.
- Responsive from phone to wide desktop; tables scroll instead of breaking.

---

## 6. Project layout

```text
index.html … register-shop.html    public pages (thin shells)
login.html                         auth shell
shop/ customer/ attendant/ admin/  46 authenticated page shells
assets/css/                        tokens, base, layout, components, pages, print
assets/js/core/                    config, utils, seed, store, auth, layout, ui,
                                   flows, api (backend client), analytics
assets/js/pages/                   public.js, auth-pages.js, app-common.js,
                                   shop.js, customer.js, attendant.js, admin.js
assets/img/                        Tanzanian shop & market photography (CC, see README credits)
backend/                           Express + Prisma REST API (see backend/README.md)
tools/                             generate-pages.js, serve-qa.py, asset helpers
```

**How it fits together.** Each HTML file only declares its `data-page`, title
and role. On load, `core/layout.js` renders the shell, `core/auth.js` enforces
the role guard against the server session, and the role script renders the
page body. `core/api.js` is the single place that talks to `/api/v1`
(credentials included, CSRF header attached). Shared table, filter, modal,
export and badge helpers live in `pages/app-common.js`.

To add a page: add it to `core/config.js` navigation, write the render
function in the role script, add a route entry, then run
`node tools/generate-pages.js` to create the shell.

---

## 7. Data & security

- The consoles fetch business records from `/api/v1`; **no accounts,
  applications, payments or credentials are stored in browser LocalStorage**.
  Only interface preferences (sidebar state, cookie consent) remain
  client-side.
- The session is an **HTTP-only cookie** (`shopcredit.sid`, SameSite=Lax,
  7-day expiry); only its SHA-256 hash exists server-side. Every
  state-changing request must echo a per-session **CSRF token** and pass an
  **Origin allow-list**.
- **Passwords** are hashed with bcrypt; sign-in and auth routes are
  **rate-limited**.
- **Money** is `DECIMAL` in PostgreSQL and computed in integer cents — never a
  floating-point number — and always serialized as a 2-dp string (TZS).
- **Multi-tenancy** is enforced in middleware: a request naming another
  shop's id fails closed with 403.
- `.env` is git-ignored; `.env.example` carries placeholders only.
- Every sensitive action (login, decision, issuance, repayment, settings)
  writes an **audit log** row.

Records are Tanzania-based: **+255** phone numbers, Tanzanian regions and
districts, platform timezone **Africa/Dar es Salaam**, currency formatted with
`Intl.NumberFormat`.

---

## 8. Testing

```bash
cd backend
npm run typecheck    # tsc --noEmit
npm test             # 163 tests, vitest + Supertest against shopcredit_test
```

Suites cover auth/sessions/CSRF, shops & multi-tenant isolation, customers &
permissions, applications & decisions, accounts & repayments (idempotency,
allocation math, the concurrent-payment row lock), receipts/notifications/
reports, the deployment-readiness flows (contact form, platform settings,
admin user management, self-service profile, payment reminders, credit-limit
enforcement, maintenance mode, sign-in auditing) and the single-origin static
hosting allow-list (pages served, `backend/` + dotfiles unreachable, JSON 404
for unknown API routes). Rate limiting is raised (not
disabled) under `NODE_ENV=test`. Live smoke scripts
(`backend/scripts/smoke-*.mjs`) exercise the same flows against a running
server and restore the seed afterwards.

---

## 9. Tech notes

- **Vanilla ES6** with classic scripts (no bundler, no framework, no ES
  modules) so the app runs from `file://` as well as from a server.
- **Bootstrap 5.3.3**, **Font Awesome 6.5.2**, **Chart.js 4.4.3**,
  **Fraunces + Inter** from Google Fonts (CDN; local photography in
  `assets/img/`).
- Backend: **Node + TypeScript + Express + Prisma + Zod**, server-side
  sessions, Vitest/Supertest. Full API reference, endpoint table and
  architecture notes live in [`backend/README.md`](backend/README.md).
- Design system: forest green / emerald / white / light grey / charcoal,
  editorial layout, soft elevation, 1px rules instead of heavy borders.
- Print styles in `assets/css/print.css` — receipts, statements, ledgers and
  reports are printable; tables export to CSV.

### Photo credits

The photography in `assets/img/` shows real Tanzanian shops, markets and
streets, sourced from [Wikimedia Commons](https://commons.wikimedia.org) and
used under the Creative Commons licences noted below. Images are stored
locally as CSS backgrounds, so no hotlinking occurs at runtime.

| Image | Scene | Author | Licence |
| --- | --- | --- | --- |
| `hero-main.jpg` | Dawn fish bargain, Dar es Salaam | Daniel Msirikale | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) |
| `hero-auth.jpg` | Cloth shop, Iringa | Andrés Moreno | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0) |
| `about-community.jpg` | Shopkeeper at the counter | Seybrah | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) |
| `storefronts.jpg` | Street shops, Stone Town | Willem van der Horst | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0) |
| `platform-mobile.jpg` | Phone shop, Sumbawanga | Helmut Spudich | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0) |

`og-image.jpg` is original ShopCredit artwork. All CC BY-SA images are
adaptations (cropped/resized) and remain available under the same licence.

---

## 10. Browser support

Current versions of Chrome, Edge, Firefox and Safari. Public pages can be
opened from `file://`; authenticated consoles require the frontend and API to
be served over HTTP.

---

## 11. Contributing

Bug reports, fixes and ideas are welcome. [CONTRIBUTING.md](CONTRIBUTING.md)
covers local setup, the exact checks CI runs, and the project rules that
matter — the 46 console pages are generated, money is never a float, and
`.env` never gets committed. Everyone participating is covered by our
[Code of Conduct](CODE_OF_CONDUCT.md).

| | |
| --- | --- |
| 🐛 Bugs and 💡 ideas | [Issue templates](.github/ISSUE_TEMPLATE/) |
| 🔒 Security | [SECURITY.md](SECURITY.md) — report **privately**, never in a public issue |
| ❓ Questions | [SUPPORT.md](SUPPORT.md) |
| 🔀 Pull requests | [CONTRIBUTING.md](CONTRIBUTING.md#pull-request-guidelines) |

---

## License

Licensed under the [MIT Licence](LICENSE) — © 2026 felix202422.

The photography in `assets/img/` is third-party work from Wikimedia Commons
and keeps its own Creative Commons licence — see
[Photo credits](#photo-credits). Bootstrap, Font Awesome, Chart.js and Google
Fonts keep their own licences.
