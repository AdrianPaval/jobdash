# @jobdash/db

Persistence plumbing: `./client` creates the typed D1 client, `./schema/<module>` holds the Drizzle tables of one owner module, `migrations/` the SQL. No business rules.

After changing the schema, run `pnpm db:generate --name <what_changed>` from the root.
