# How ApplyTrack works

## The big picture

```
Browser ──> Next.js (pages + proxy.ts) ──/api/* rewrite──> Express API ──SQL──> PostgreSQL
                                                              │
               cookie with a signed JWT, checked by the API on every request
```

- **Next.js** (`web/`) serves the pages. Its `next.config.ts` rewrites `/api/*` to the Express server, so the browser
  only talks to one domain: no CORS, and the session cookie stays first-party.
- **`proxy.ts`** runs before each page. No session cookie means a redirect to `/login`; a signed-in user who opens
  `/login` goes to the board. This is only a convenience. The real check is the JWT verification in the API.
- **Express** (`server/`) owns the data, the validation and the auth.

## Data model

| Table | What it stores |
| --- | --- |
| `users` | email, name, bcrypt password hash |
| `resumes` | the résumé versions a user sends out |
| `applications` | company, role, stage, source, link, notes, résumé used, applied date, next deadline |
| `stage_events` | one row every time an application changes stage |

Two details worth knowing:

- `applications.company_key` is the company name lowercased with "Pvt Ltd", "Technologies" and punctuation
  removed. "Acme Technologies Pvt. Ltd." and "ACME" both become `acme`, which is how repeat applications are caught.
- The dashboard's "got a reply" number comes from `stage_events`, not the current stage. An application that
  reached the assessment stage and was then rejected still counts as a reply, because the company did respond.

## A request, start to finish: dragging a card to "Interview"

1. dnd-kit reports the drop. The board page (`app/(app)/page.tsx`) calls the `useMoveStage` mutation.
2. `onMutate` updates the cached list straight away, so the card moves with no wait.
3. A `PATCH /api/applications/42` request goes out with `{ "stage": "interview" }`.
4. `requireAuth` reads the JWT from the cookie and sets `req.userId`.
5. Zod checks the body. An unknown stage gets a 400 response.
6. Inside one transaction the route updates the row and inserts a `stage_events` row.
   Every query includes `AND user_id = $n`, so a user can only ever touch their own rows.
7. If anything fails, `onError` puts the old list back. Either way, the board, deadlines and stats refetch.

## Security choices

- Passwords are hashed with bcrypt (cost 12). The plain password is never stored or logged.
- The session token is in an **httpOnly** cookie, so JavaScript on the page cannot read it, which limits the damage
  from any XSS bug. `SameSite=Lax` blocks most cross-site request forgery.
- Sign-in and sign-up are rate-limited to 20 attempts per 15 minutes per IP.
- A wrong password and an unknown email return the same message, so the form can't be used to find accounts.
- All SQL uses parameters (`$1`, `$2`), never string building with user input, which prevents SQL injection.
- `helmet` sets standard security headers.

## Why these choices

- **Plain SQL instead of an ORM**: the queries are short, and writing them directly means I can explain exactly
  what runs against the database. The stats endpoint uses `COUNT(*) FILTER (WHERE ...)`, which is easy in SQL.
- **TanStack Query**: it handles loading states, caching and refetching, and makes optimistic updates simple.
- **Next.js with a separate Express API** instead of putting everything in Next.js route handlers: the API can be
  tested on its own with Supertest, and it could serve a mobile app later without changes.
- **Express 5**: errors thrown in async route handlers go to the error handler automatically, so routes don't need
  a try/catch each.
- **Tests against a real Postgres** instead of mocks: the bugs that matter here (the per-user filter, transactions,
  the CHECK on stages) only show up with the real database.

## Questions I'd expect in an interview

- *How do you stop one user from seeing another user's applications?* Every query filters on `user_id`, taken from
  the verified JWT and never from the request body. There is a test for read, update and delete.
- *What does `proxy.ts` do, and is it your security?* It redirects signed-out visitors before the page loads. It only
  checks that a cookie exists, so it is not the security boundary; the API verifies the token on every request.
- *Why a cookie instead of localStorage for the token?* JavaScript can't read an httpOnly cookie, so an XSS bug
  can't steal the session.
- *What happens if the save fails after the card has already moved?* The mutation keeps the previous list and
  restores it in `onError`.
- *How would you scale it?* The indexes on `(user_id, stage, position)` and `(user_id, deadline_at)` cover the main
  queries. Next steps would be pagination on the board, a background job for email reminders, and read replicas
  if the dashboard got heavy.
