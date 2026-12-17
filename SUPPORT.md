# Support

Thanks for using ShopCredit. This is a small project, so the fastest answers
come from the right channel.

## Where to get help

| Question | Channel |
| --- | --- |
| Something looks like a bug | [Bug report](../../issues/new?template=bug_report.yml) |
| A feature or improvement idea | [Feature request](../../issues/new?template=feature_request.yml) |
| How do I run it / why does this fail locally? | [Discussion in an issue](../../issues/new?template=bug_report.yml) — include your steps |
| Security problem | [SECURITY.md](SECURITY.md) — **never a public issue** |
| Conduct concern | [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) |

Please search [open and closed issues](../../issues) first — most questions
have already been asked.

## Before you ask

1. Read the [README](README.md). §2 (**Run it**), §3 (**Sign-in
   credentials**) and §8 (**Testing**) answer the common setup questions.
2. Confirm the API is healthy: `GET http://127.0.0.1:4000/api/v1/health`
   should return `200`.
3. Check the browser console and the network tab — the error there is usually
   the whole answer.
4. Run `npm run typecheck` and `npm test` in `backend/` if you changed code.

## What to include

- What you were trying to do, and the exact steps to get there
- The page or API route, and your role (admin / owner / attendant / customer)
- What you expected, what happened instead
- Relevant console output, network errors and log lines
- Your environment: Node version, PostgreSQL version, OS, local or deployed

**Never paste a password, a session cookie, or anything from `.env`.**

## What to expect

This is maintained in spare time, so there is no guaranteed response time.
Issues with a clear reproduction get attention first. If you do not hear back
within a couple of weeks, a polite bump on your own issue is welcome.

Interested in improving the code itself? See [CONTRIBUTING.md](CONTRIBUTING.md).
