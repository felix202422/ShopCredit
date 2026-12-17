# Contributing to ShopCredit

Thanks for taking the time to contribute. This document is the short version
of how the project works and what a good contribution looks like.

By contributing you agree that your contributions are licensed under the
[MIT licence](LICENSE) of this repository, and that you have read our
[Code of Conduct](CODE_OF_CONDUCT.md).

## Where to start

| Type | Where |
| --- | --- |
| Bug report | [Bug report](../../issues/new?template=bug_report.yml) |
| Feature idea | [Feature request](../../issues/new?template=feature_request.yml) |
| Security issue | [SECURITY.md](SECURITY.md) — **do not open a public issue** |
| Usage question | [SUPPORT.md](SUPPORT.md) |

Please search existing issues before opening a new one.

## Development setup

Prerequisites: **Node.js 20+** and **PostgreSQL 14+**.

```bash
git clone https://github.com/felix202422/ShopCredit.git
cd ShopCredit/backend
npm ci
cp .env.example .env        # Windows: copy .env.example .env
# edit .env -> set DATABASE_URL with your PostgreSQL password
npm run prisma:push         # create tables
npm run db:seed             # demo shops, users, applications, accounts
npm run dev                 # http://127.0.0.1:4000
```

The Express server also serves the static frontend, so
**<http://127.0.0.1:4000/>** is the whole site — no second server needed.
Demo credentials are in [README §3](README.md#3-sign-in-credentials).

## Before you open a pull request

Run everything CI runs:

```bash
cd backend
npm run typecheck    # tsc --noEmit
npm test             # 163 tests, vitest + Supertest
```

For frontend changes also syntax-check the JavaScript you touched:

```bash
# from the repository root
node --check assets/js/core/your-file.js
```

Both must pass locally — CI runs exactly these checks on every push and pull
request.

## Project rules that matter

- **The 46 console pages are generated.** Never hand-edit
  `shop/*.html`, `customer/*.html`, `attendant/*.html` or `admin/*.html`.
  Change the template in [`tools/generate-pages.js`](tools/generate-pages.js)
  and re-run:

  ```bash
  node tools/generate-pages.js
  ```

- **Money is `DECIMAL`, never a float.** Amounts are handled in integer cents
  in the API and stored as exact decimals in PostgreSQL. Do not introduce
  `parseFloat`/`Number` arithmetic on money.
- **Multi-tenant isolation is enforced on the server.** Every scoped query
  goes through the role and tenant guards — a frontend change never
  substitutes for an authorisation check.
- **No secrets, ever.** `.env` is gitignored and must stay that way. Use
  `.env.example` for documentation; put no credentials in issues, commits,
  tests or screenshots.
- **Keep the public site's design unchanged** unless the change *is* a design
  change. The 59 HTML pages share `assets/css/` and `assets/js/core/`; prefer
  editing a shared file over copying markup into a page.
- **Tests travel with the change.** Backend behaviour changes need a test.

## Pull request guidelines

1. Branch from `main`; keep the PR focused on one thing.
2. Write a description that says *what* changed and *why*, plus how you
   verified it (tests run, page checked in a browser).
3. Do not include build output, editor settings for your machine, or
   `.env` files.
4. Screenshots help a lot for anything visual.

## Style

- **TypeScript**: strict mode, Zod for request validation, small focused
  modules under `backend/src/modules/`.
- **JavaScript**: vanilla ES6, classic scripts (no bundler, no ES modules),
  `SC.*` namespace, no dependencies beyond the CDNs already loaded.
- **CSS**: design tokens in `assets/css/tokens.css` (`--forest-*`,
  `--emerald-*`, `--line`, `--muted`). Use the tokens, not raw hex values.
- Comments explain *why*, not *what*.

## Reporting bugs

Include the role you signed in as, the page, the exact steps, what you
expected, what happened, and any console/network errors. Never paste a real
password, session cookie or `.env` value.
