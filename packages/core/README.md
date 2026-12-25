# @jobdash/core

All business rules and queries, one folder per feature. Apps build it once per request with `createCore({ db, files })`. `core.system()` is for the ingest Worker, scripts and the health check; `core.as(actor)`, for everything a user does, arrives with sign-in.

`@jobdash/core/schemas` holds the Zod schemas and is safe to import in client code.
