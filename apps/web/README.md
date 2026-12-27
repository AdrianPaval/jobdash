# @jobdash/web

The Next.js app, built with OpenNext. Routes stay thin and read data through `@jobdash/core`.

- `/api/auth/*` is Better Auth, set up in `src/server/auth/`. Nobody can sign up yet; `pnpm db:bootstrap-owner` creates the owner.
- Secrets: `BETTER_AUTH_SECRET`, `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`, set per environment (ADR 0013). `/api/health` answers 500 without the first. Never replace it lightly: it also encrypts the 2FA keys.
- `GET /api/health` reads the database and the file store.
- `POST /api/preferences` saves the language or the theme in a cookie.
- `POST /api/ingest` starts the ingest Workflow; `GET /api/ingest?id=` reports on a run. Local and preview only.
