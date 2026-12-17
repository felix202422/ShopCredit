# Security Policy

## Supported versions

Security fixes land on `main`. This project does not maintain released
versions, so the latest commit on `main` is the only supported line:

| Version | Supported |
| --- | --- |
| `main` (latest commit) | ✅ |
| Any older commit or fork | ❌ |

## Reporting a vulnerability

**Please do not report security vulnerabilities through a public issue.**

Report them privately with GitHub's confidential advisory form:

**<https://github.com/felix202422/ShopCredit/security/advisories/new>**

If that link is unavailable, contact the maintainer directly through
[GitHub](https://github.com/felix202422) and ask for a private channel, or use
the contact form at <https://www.shopcredit.co.tz/contact.html> with the
subject "Security" — do not include exploit details in a public message.

Include as much of the following as you can:

- What the issue is and where it lives (route, page, file)
- Steps to reproduce, ideally against a local build
- The impact (what an attacker gains: data, actions, access)
- Any proof-of-concept, screenshots or request/response traces
- Whether you have disclosed it anywhere else already

**Please do not include real user credentials, session cookies, or `.env`
values** in a report — describe them instead.

## What to expect

- Acknowledgement as soon as the report is received, typically within 7 days
- An honest assessment and a fix plan for confirmed issues
- Credit in the fix commit or release notes if you want it
- Coordinated disclosure: we will agree a date with you before anything goes
  public

Reports that are rejected (not reproducible, no security impact, out of scope)
get an explanation rather than silence.

## Scope

In scope:

- The Express API under `/api/v1` and the static frontend it serves
- Authentication, session handling, CSRF, authorisation and role checks
- Multi-tenant isolation — one shop or customer reading another's data
- Money handling, credit limits and repayment allocation
- Stored XSS, injection, SSRF, path traversal and file disclosure
  (`backend/`, `.env`, `.git` must stay unreachable)
- Rate limiting and abuse of sensitive endpoints

Out of scope:

- Denial of service and volumetric testing against production
- Social engineering of users or staff
- Issues in third-party dependencies with no impact on this application
  (report those upstream)
- Findings that require an already-compromised account or device
- The demo credentials documented in [README §3](README.md#3-sign-in-credentials)
  — those are intentionally public

## Safe harbour

We consider good-faith security research to be authorised conduct: you will not
face legal action from us for testing within this scope, as long as you

- avoid privacy violations, data destruction and service disruption
- only access or modify data you need to demonstrate the issue
- stop and tell us as soon as you are done, and delete anything you copied

## Non-security bugs

Use the [bug report form](.github/ISSUE_TEMPLATE/bug_report.yml) instead —
see [CONTRIBUTING.md](CONTRIBUTING.md).
