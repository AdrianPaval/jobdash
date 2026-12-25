# Jobdash

A dashboard for a developer's job search: it collects postings from public job APIs every day, matches them against your CV, and shows what the market asks for. In English and Italian.

> Work in progress. So far the repo has the foundations: two Workers, two environments and the pipeline that deploys them. "Jobdash" is a working name.

## How it's built

| Workspace                        | What it does                                                  |
| -------------------------------- | ------------------------------------------------------------- |
| [`apps/web`](apps/web)           | Next.js 16 on Cloudflare Workers, through OpenNext            |
| [`apps/ingest`](apps/ingest)     | A second Worker: a Workflow that will sync job postings daily |
| [`packages/core`](packages/core) | All business rules and queries, one folder per feature        |
| [`packages/db`](packages/db)     | Drizzle schema, migrations and the D1 client                  |

Every decision is written down in [docs/adr](docs/adr/README.md). The planning behind them is in [docs/planning](docs/planning/map.md).

## Run it

You need Node 24 (22.19 also works) and pnpm.

```sh
pnpm install
cp apps/web/.dev.vars.example apps/web/.dev.vars
cp apps/ingest/.dev.vars.example apps/ingest/.dev.vars
pnpm db:migrate:local
pnpm dev
```

The app is at http://localhost:3000. No Cloudflare account is needed: D1, R2 and the Workflow run locally.

`pnpm lint`, `pnpm typecheck` and `pnpm test` run the checks. `pnpm build` needs Linux, macOS or WSL.

## Pipeline

- **Pull request:** lint, tests, types and build, then a private preview with its own address.
- **Merge:** record a database restore point, migrate, deploy both Workers, then smoke-test production.

See [CONTRIBUTING.md](CONTRIBUTING.md) for the definition of done.
