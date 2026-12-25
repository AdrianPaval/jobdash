# @jobdash/web

The Next.js app, built with OpenNext. Routes stay thin and read data through `@jobdash/core`.

- `GET /api/health` reads the database and the file store.
- `POST /api/ingest` starts the ingest Workflow; `GET /api/ingest?id=` reports on a run. Local and preview only.
