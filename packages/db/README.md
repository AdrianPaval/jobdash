# @jobdash/db

Persistence plumbing: `./client` creates the typed D1 client, `./schema/<module>` holds the Drizzle tables of one owner module, `migrations/` the SQL. No business rules.

After changing the schema, run `pnpm db:generate --name <what_changed>` from the root.

`./seed` holds the lists of skills and roles (ADR 0017). `seed/skills.ts` says how a line is written. After an edit, raise the version in `seed/index.ts` and run `pnpm taxonomy:migrate <what_changed>`.
