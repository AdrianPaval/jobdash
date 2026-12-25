# @jobdash/db

Persistence plumbing: `./client` creates the typed D1 client, `./schema` holds the Drizzle tables, `migrations/` the SQL. No business rules.

After changing the schema, run `pnpm db:generate --name <what_changed>` from the root.
