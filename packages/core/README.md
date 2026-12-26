# @jobdash/core

All business rules and queries, one folder per feature. Apps build it once per request with `createCore({ db, files, clock, ids })`:

- `core.as(actor)` gives a signed-in user's facades, which check capabilities and read only that user's data. Empty until issue 1.2.
- `core.system()` is for the ingest Worker, scripts and the health check.

`@jobdash/core/schemas` holds the Zod schemas and is safe to import in client code. `@jobdash/core/testing` holds `testCore`, the clock and ID fakes and the factories.
