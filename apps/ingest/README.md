# @jobdash/ingest

The Worker that syncs job postings, every day at 03:17 UTC in production. It has no public address: `web` starts its Workflow through a cross-script binding. `pnpm ingest:run --env <local|preview|prod>` starts a run by hand.

- `src/run-ingest.ts`: a run's steps. The sources run side by side, and one that fails doesn't stop the others. The last step deletes guests who were away too long (ADR 0023). It runs after the run is saved, so it can't affect the jobs, and reports two counts: `deleted` and `failed`.
- `src/http.ts`: every request to a source, with the User-Agent, `Retry-After`, the daily budget and a raw copy in R2.
- `src/adapters/<key>/`: one folder per source, or per system that hosts companies' own boards (Ashby, Greenhouse, Lever, Recruitee, Workable).
- `config/companies.ts`: the companies whose boards we read, in production only. A new line needs `pnpm sources:validate-board <ats>:<slug>` first.

Only production reads the live sources. Everywhere else a run reads the recorded fixtures, whose names, texts and links are fictional. `pnpm fixtures:record <source> --file <response.json>` makes those of the feeds. Those of the boards are written by hand, for the companies in `config/fictional-companies.ts`.

`src/ai-check/` makes a few real AI calls on fictional postings, on preview only: `pnpm check:ai`, or the "AI check" workflow on GitHub. Preview holds its secrets: `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `AI_GATEWAY_URL` and `AI_GATEWAY_TOKEN`.
