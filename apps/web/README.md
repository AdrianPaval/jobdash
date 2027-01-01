# @jobdash/web

The Next.js app, built with OpenNext. Routes stay thin and read data through `@jobdash/core`.

- `/api/auth/*` is Better Auth, set up in `src/server/auth/`. Joining takes an invite, by password or with GitHub; `pnpm db:bootstrap-owner` creates the owner.
- Secrets: `BETTER_AUTH_SECRET`, `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`, set per environment (ADR 0013). `/api/health` answers 500 without any of them, except on a computer (`APP_ENV=local`), which can do without GitHub. Never replace it lightly: it also encrypts the 2FA keys.
- `GET /api/health` reads the database and the file store.
- `POST /api/display` saves the language or the theme in a cookie.
- `/invite#<code>`, `/sign-up` and `/reset-password#<token>` are open to visitors. What follows the `#` never reaches a server.
- A CV's PDF is made in the browser (`src/features/cv/pdf`) and never sent or kept. `vendor/yoga` is its layout engine, converted so that the Content Security Policy can stay as it is (ADR 0026). Don't edit it: after an update of `@react-pdf/renderer`, a failing test says when to run `node scripts/convert-yoga.ts`.
- `/admin` has the owner's button that starts an ingest run, `/admin/invites` the invites and `/admin/users` everyone who joined. `/account` links the owner to the invites and the users, and has everyone's sign-in settings, data export (`/api/account/export`) and account deletion.
