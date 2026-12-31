# @jobdash/core

All business rules and queries, one folder per feature. Apps build it once per request with `createCore({ db, files, clock, ids })`:

- `core.as(actor)` gives a signed-in user's facades, which check capabilities and read only that user's data. So far: `jobs.search()` and `jobs.detail()`, `account` with `scope`, `saveScope`, `signInMethods`, `unlinkGitHub`, `exportData` and `delete`, `cv` with `list`, `get`, `create`, `update`, `delete` and `setActive`, `skills.options()`, what a CV can name, `sandbox` for guests, with `status`, `load`, `reset` and `dismissWelcome`, and `applications` with `applyNext`, `saved`, `save`, `unsave`, `reorder` and `resortByMatch`.
- `core.as(actor).admin` holds the owner's `invites` and `users`. For anyone else its methods answer "not found".
- `core.visitor()` is for sign-up: `checkCode()`, `claim()`, `settle()` and `seedSandbox()`.
- `core.system()` is for the ingest Worker, scripts and the health check. `users.expireGuests()` deletes guests who were away too long. `ingest` holds a run's steps, and each may be repeated safely. The last of them reads the skills, the role and the level of new and changed jobs with a dictionary (`src/skills`).

`pnpm skills:eval` scores that dictionary against `src/skills/fixtures`: 100 rewritten postings, whose skill wording is real and whose other text is fictional.

`@jobdash/core/schemas` holds the Zod schemas and is safe to import in client code. `@jobdash/core/testing` holds `testCore`, the clock and ID fakes, the factories and `buildFixtureCatalog`, the 300 fictional jobs of `pnpm db:seed`.
