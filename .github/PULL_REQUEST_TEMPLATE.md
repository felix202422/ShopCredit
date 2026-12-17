## What changed

<!-- Say *what* and *why*, not just which files. Link the issue with
     "Fixes #123" if there is one. -->

## How it was verified

<!-- e.g. "npm run typecheck + npm test (163 passed)", "clicked through
     shop/dashboard.html -> customers.html in Chrome, no console errors" -->

-

## Type of change

- [ ] Bug fix
- [ ] New feature
- [ ] Documentation only
- [ ] Refactor / cleanup with no behaviour change

## Checklist

- [ ] `cd backend && npm run typecheck` passes
- [ ] `cd backend && npm test` passes (163 tests)
- [ ] Frontend JS touched by this change passes `node --check`
- [ ] New or changed backend behaviour has a test
- [ ] Console pages were regenerated with `node tools/generate-pages.js`
      (I did **not** hand-edit files under `shop/`, `customer/`,
      `attendant/` or `admin/`)
- [ ] No secrets, credentials or `.env` content in the diff
- [ ] Money still uses `DECIMAL` / integer-cent maths — no floats
- [ ] UI changes include a screenshot

## Notes for the reviewer

<!-- Anything tricky, anything you deliberately left out, follow-ups. -->
