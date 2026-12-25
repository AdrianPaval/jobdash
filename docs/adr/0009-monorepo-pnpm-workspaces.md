# 0009. One repo with pnpm workspaces: web, ingest, shared db

- Status: Accepted (amended by [0022](0022-module-boundaries-and-folder-layout.md): adds `packages/core`; `db` holds persistence plumbing only)
- Date: 2026-12-23

## Context

There are two deployables, the Next.js `web` Worker and the `ingest` Worker ([0004](0004-ingest-worker-cron-workflow.md)), writing to the same D1 tables.

## Decision

- One repository using **pnpm workspaces**.
- Two deployables: `web` and `ingest`.
- A shared **`db` package** holds the Drizzle schema and data access, the single source of truth for both Workers.
- Detailed folder layout and module boundaries are decided later, in the codebase-structure work.

## Alternatives considered

- **Two repositories.** Rejected: the schema would drift between them.
- **Turborepo/Nx.** Not needed at this size; can be added later.

## Consequences

- CI builds and deploys both Workers from one pipeline ([0011](0011-ci-cd-github-actions.md)).
