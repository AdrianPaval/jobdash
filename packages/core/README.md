# @jobdash/core

All business rules and queries, one folder per feature. Apps build it once per request with `createCore({ db })` and call it through `core.system()`.

`@jobdash/core/schemas` holds the Zod schemas and is safe to import in client code.
