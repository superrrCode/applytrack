# ApplyTrack

A job-application tracker I built after applying to over a thousand jobs in a few weeks and losing track of
deadlines, assessments and which résumé went where.

It keeps every application on a board, warns you before an assessment deadline passes, stops you from applying
to the same company twice, and shows which job sites and which résumé versions actually get replies.

![Board](docs/board.png)

## What it does

- **Pipeline board**: drag applications between Wishlist, Applied, Assessment, Interview, Offer and Rejected.
  The card moves instantly and rolls back if the save fails.
- **Deadline alerts**: anything due in the next three days, or already overdue, is pinned to the top.
- **One application per company**: adding a second role at a company you already applied to shows a warning.
  You can still add it on purpose.
- **Résumé versions**: record which version you sent, then compare reply rates per version.
- **Dashboard**: response rate, interviews, missed deadlines, and reply rates by job site and by résumé.
- **CSV import**: upload a Google Sheets or Excel export. My own 1,337-row tracker imported in about a second
  and flagged 443 repeat applications to companies I had already applied to.

![Dashboard](docs/dashboard.png)

## Stack

| Part | Tools |
| --- | --- |
| Frontend | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS, TanStack Query, dnd-kit, Recharts |
| Backend | Node.js, Express 5, TypeScript, Zod validation |
| Database | PostgreSQL with plain SQL migrations (no ORM) |
| Auth | bcrypt password hashing, JWT in an httpOnly cookie, rate-limited sign-in |
| Testing | Vitest + Supertest API tests against a real Postgres, Playwright browser tests |
| Delivery | GitHub Actions CI, Docker image for the API, Next.js frontend ready for Vercel |

## Run it locally

You need Node 22 and Docker (for Postgres).

```bash
docker compose up -d          # starts Postgres on :5432
npm install
cp .env.example server/.env
npm run seed -w server        # optional: demo account demo@applytrack.dev / demo-password-1
npm run dev                   # API on :4000, app on http://localhost:3000
```

## Tests

```bash
npm test                      # API tests (needs the applytrack_test database from docker compose)
npm run build && npm start    # then, in another terminal:
npm run test:e2e              # browser tests
```

The API tests cover sign-up and sign-in, the one-per-company rule, stage history, deadlines, CSV import, and
that one user can never read, change or delete another user's data.

## How it's put together

See [docs/how-it-works.md](docs/how-it-works.md) for the data model, the request flow and the design decisions.

## Deploying

- **API**: the Dockerfile builds the Express server. It runs on Render, Railway or Fly.io with a managed Postgres
  (I use Supabase). Set `DATABASE_URL` and `JWT_SECRET`; migrations run on start.
- **Frontend**: deploy `web/` to Vercel and set `API_URL` to the API's address. Next.js forwards `/api/*` to it,
  so the browser only ever talks to one domain and the session cookie stays first-party.
