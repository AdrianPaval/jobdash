# Research: Next.js on Cloudflare: platform capabilities and limits (Dec 2026)

Ticket: [issues/01-cloudflare-nextjs-platform.md](../issues/01-cloudflare-nextjs-platform.md). Researched 2026-12-22 against official docs. Each claim links to its source. Unverified points are marked **[UNVERIFIED]**.

## Summary

- **There are two adapters now.** Cloudflare's docs recommend **vinext** (a Vite reimplementation of the Next.js API; 1.0 released around 2026-09-28) for *new* Next.js apps. **OpenNext** (`@opennextjs/cloudflare`) is now positioned as the path for existing apps, with advice to migrate "when compatibility allows". OpenNext builds your real `next build` output and supports all Next.js 16 minors plus the latest 15.x. vinext targets 16.x, and its own README says to use it in production "with caution" ([CF Next.js guide](https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/), [CF OpenNext guide](https://developers.cloudflare.com/workers/framework-guides/web-apps/opennext/), [OpenNext](https://opennext.js.org/cloudflare), [vinext README](https://github.com/cloudflare/vinext)).
- **Workers Free probably can't run SSR Next.js reliably.** It allows 10 ms CPU per request and per cron run, and 50 subrequests. **Workers Paid ($5/month minimum)** allows 30 s CPU by default (up to 5 min), 15 min for hourly-or-slower crons, and 10,000 subrequests. It also includes 10M requests, D1 (25B reads, 50M writes, 5 GB) and more, which is far more than this app needs ([limits](https://developers.cloudflare.com/workers/platform/limits/), [pricing](https://developers.cloudflare.com/workers/platform/pricing/)).
- **D1 fits.** Paid allows 10 GB per database (Free: 500 MB) and 1,000 queries per invocation, and a `db.batch()` call counts as one query. Each query can bind at most 100 parameters, and a row can be at most 2 MB. Time Travel point-in-time restore is always on: 30 days on Paid, 7 on Free, at no extra cost. Drizzle supports D1, and Wrangler can apply Drizzle-generated migrations ([D1 limits](https://developers.cloudflare.com/d1/platform/limits/), [Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/), [migrations](https://developers.cloudflare.com/d1/reference/migrations/), [Drizzle D1](https://orm.drizzle.team/docs/connect-cloudflare-d1)).
- **For daily ingestion,** a Cron Trigger (UTC) starts a **Workflow**: durable steps with automatic retries, available on Free and Paid. Queues are optional for further fan-out.
- **Other building blocks:** R2 stores CV PDFs (10 GB free, no egress fees). The Rate Limiting binding is GA but approximate and counts per Cloudflare location.
- **Deployments:** Workers Builds connects to GitHub and builds a preview for every non-production branch, with the URL posted as a PR comment.
- **Secrets:** use `wrangler secret put`, with `.dev.vars`/`.env` files locally.

### Recommendation

1. **Budget for Workers Paid at $5/month.** It is the whole budget, and nothing else in this design should exceed the included usage. Free is fine only for early prototyping.
2. **Adapter: use OpenNext (`@opennextjs/cloudflare`) on Next.js 16, and keep vinext as a fallback to check later.** OpenNext runs the real Next.js build, so next-intl, auth libraries and Server Actions behave as they do upstream. Cloudflare's preference for vinext is real, but vinext self-describes as "use with caution" and only reached 1.0 three months ago. Moving later is a documented path. *This is a judgement call:* if the planner wants to follow Cloudflare's default, run a one-day vinext spike first (`vinext check`).
3. **Do not use a `proxy.ts`/middleware.** In Next.js 16, Proxy always runs on Node.js. OpenNext supports Node Proxy only experimentally (since 1.20.3), and Cloudflare's OpenNext page says Node middleware is "not yet supported". Instead:
   - Use **next-intl without i18n routing**, with the locale stored in a cookie and read in `i18n/request.ts`. An invite-only dashboard doesn't need per-locale URLs for SEO.
   - Check auth in layouts and Server Functions, which is what the Next.js docs recommend anyway.
4. **Data: D1 + Drizzle.**
   - Generate migrations with `drizzle-kit generate` and apply them with `wrangler d1 migrations apply`, setting `migrations_dir` (and `migrations_pattern` if Drizzle nests folders).
   - Chunk bulk inserts to stay under 100 bound parameters per statement, and wrap them in `db.batch()`.
5. **Ingestion: a separate small Worker** with a daily Cron Trigger that starts a Workflow, with one `step.do` per job source or page, writing to the same D1 database. Keeping it separate from the Next.js worker means:
   - the Next.js worker carries no Durable Objects, which would disable Version (preview) URLs;
   - you don't depend on custom-worker wiring in OpenNext **[UNVERIFIED that OpenNext can't host a `scheduled` handler; I didn't check this]**.
6. **Caching:** the dashboard is per-user and dynamic, so use no ISR or only minimal ISR. If ISR is needed, OpenNext's "small site" setup is R2 incremental cache + DO queue + D1 tag cache. That setup adds Durable Objects, which lose Version URLs, so avoid it unless needed.
7. **Previews:** use Workers Builds with the GitHub integration.
   - Version URLs **run against production resources** and are **public by default**. Use a separate preview D1 database and R2 bucket (via Wrangler environments), and put Cloudflare Access in front of them.

---

## 1. Adapters: OpenNext vs vinext

**OpenNext (`@opennextjs/cloudflare`)**
- Supports all minors and patches of Next.js 16 and the latest minor of 15. Next.js 14 has reached end of life and is not supported ([opennext.js.org/cloudflare](https://opennext.js.org/cloudflare)).
- Supported features: App Router, Route Handlers, dynamic routes, SSG, SSR, Middleware, image optimization, PPR, Pages Router, ISR, `after`, Composable Caching (`'use cache'`), Turbopack (same source).
- Uses the Node.js runtime on Workers (`nodejs_compat`). The Edge runtime "does not support all Next.js features" (same source).
- Node Proxy (`proxy.ts`) has had experimental support since 1.20.3 (same source). Cloudflare's page still says "Node.js middleware introduced in Next.js 15.2 is not yet supported" ([CF OpenNext guide](https://developers.cloudflare.com/workers/framework-guides/web-apps/opennext/)). Treat it as not production-ready.
- **Windows:** "full support is not guaranteed". WSL or Linux CI is recommended ([opennext.js.org/cloudflare](https://opennext.js.org/cloudflare)). **This matters because the developer is on Windows,** so build and deploy through Workers Builds (Linux) or WSL.
- **Setup** ([get-started](https://opennext.js.org/cloudflare/get-started)):
  - Wrangler ≥ 3.99.0, the `nodejs_compat` flag, and `compatibility_date` ≥ 2024-09-23. Use ≥ 2025-05-05 to avoid `FinalizationRegistry` errors ([troubleshooting](https://opennext.js.org/cloudflare/troubleshooting)).
  - An `open-next.config.ts` file and the `preview`/`deploy`/`upload`/`cf-typegen` scripts.
  - `initOpenNextCloudflareForDev()` in `next.config.ts` so bindings work under `next dev`.
  - `getCloudflareContext()` to access bindings.
- **Known pitfall:** DB clients created globally can fail with "Cannot perform I/O on behalf of a different request". Create clients per request ([troubleshooting](https://opennext.js.org/cloudflare/troubleshooting)).
- **Worker size limit:** 64 MiB uncompressed on Free and Paid ([opennext.js.org/cloudflare](https://opennext.js.org/cloudflare), [limits](https://developers.cloudflare.com/workers/platform/limits/)). Global scope must start within 1 s ([limits](https://developers.cloudflare.com/workers/platform/limits/)).

**vinext**
- "Cloudflare recommends vinext as the default way to run Next.js applications on Cloudflare Workers". C3 (`npm create cloudflare@latest -- --framework=next`) and Wrangler auto-config now scaffold vinext ([CF Next.js guide](https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/), [CF OpenNext guide](https://developers.cloudflare.com/workers/framework-guides/web-apps/opennext/)).
- Supports App and Pages Router, RSC, Server Actions, streaming SSR, ISR, and middleware/proxy. Bindings come from `cloudflare:workers` ([CF Next.js guide](https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/), [blog](https://blog.cloudflare.com/vinext-nextjs-on-vite/)).
- Caveats from the README ([github.com/cloudflare/vinext](https://github.com/cloudflare/vinext)):
  - "use with caution"; it has "not yet been battle-tested".
  - Targets Next.js 16.x only.
  - `"use cache"`/Cache Components are only partly implemented.
  - Build-time image and font optimization is incomplete.
  - i18n is marked partial. The README describes Pages Router locale routing; App Router next-intl isn't covered.
- **[UNVERIFIED]** I found no official next-intl + vinext guidance. One community report (non-primary) describes next-intl breaking during a vinext migration.

## 2. Workers plans: Free vs Paid

Sources: [limits](https://developers.cloudflare.com/workers/platform/limits/), [pricing](https://developers.cloudflare.com/workers/platform/pricing/).

| | Free | Paid ($5/mo minimum) |
|---|---|---|
| Requests | 100k/day | 10M/mo included, then $0.30/M |
| CPU per HTTP request | 10 ms | 30 s default, up to 5 min (30M CPU-ms/mo included) |
| CPU per Cron run | 10 ms | 30 s default (<1 h interval); 15 min for intervals ≥ 1 h |
| Cron wall-clock duration | 15 min | 15 min |
| Memory | 128 MB | 128 MB |
| Subrequests per invocation | 50 | 10,000 |
| Cron Triggers per account | 5 | 1,000 |
| Vars/secrets per Worker | 64 (5 KB each) | 128 (5 KB each) |
| Static assets per version | 20,000 files, 25 MiB each | 100,000 files |

- There are no egress charges ([pricing](https://developers.cloudflare.com/workers/platform/pricing/)).
- Request body limit: 100 MB on Free/Pro *zone* plans ([limits](https://developers.cloudflare.com/workers/platform/limits/)).
- Moving from Free to Paid: a version deployed before the upgrade keeps the old CPU default until you redeploy (same source).
- **[Non-primary corroboration]** Several public GitHub issues report Next.js SSR renders needing ~13 to 80 ms CPU, which hits error 1102 on Free (e.g. [psatomas.com#44](https://github.com/psatomas/psatomas.com/issues/44)).

## 3. D1

**Limits** ([D1 limits](https://developers.cloudflare.com/d1/platform/limits/))

| | Free | Paid |
|---|---|---|
| Databases | 10 | 100k included |
| Max database size | 500 MB | 10 GB |
| Storage per account | 5 GB | 1 TB |
| Queries per Worker invocation | 50 | 1,000 |
| Time Travel retention | 7 days | 30 days |

Limits that apply on both plans:
- SQL statement length: 100 KB.
- **Bound parameters per query: 100.**
- String, BLOB or row size: 2 MB.
- Columns per table: 100.
- Query duration: 30 s.
- A `db.batch()` call counts as one query.

**Pricing** ([pricing](https://developers.cloudflare.com/workers/platform/pricing/))
- Free: 5M rows read/day and 100k rows written/day.
- Paid: 25B reads and 50M writes per month included, then $0.001/M reads and $1.00/M writes. Storage is $0.75/GB-month beyond 5 GB.
- **[UNVERIFIED]** I did not confirm whether index updates count as extra "rows written". Check D1 pricing details when sizing indexes.

**Time Travel** ([Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/))
- Always on and free. Restore to a timestamp or bookmark with `wrangler d1 time-travel restore`.
- A restore is destructive (it overwrites in place), but it returns an undo bookmark.

**Migrations** ([migrations](https://developers.cloudflare.com/d1/reference/migrations/))
- Migrations are `.sql` files tracked in the `d1_migrations` table.
- Config keys: `migrations_dir`, `migrations_table`, and `migrations_pattern`. Use `migrations_pattern` for ORM layouts such as `migrations/*/migration.sql`. Generate those files with `drizzle-kit generate`.
- The docs now also mention a new `cf` CLI that is wire-compatible with `wrangler d1 migrations`.

**Drizzle**
- `drizzle(env.DB)` from `drizzle-orm/d1`. The docs say "Drizzle ORM fully supports the Cloudflare D1 database" ([Drizzle D1](https://orm.drizzle.team/docs/connect-cloudflare-d1)).
- drizzle-kit uses `dialect: 'sqlite'` and `driver: 'd1-http'`, with an account ID, database ID and token. Workflows: `push` for development, or `generate` then `migrate` ([Drizzle D1 get-started](https://orm.drizzle.team/docs/get-started/d1-new)).
- Drizzle's current docs install `drizzle-orm@rc` (the v1 release candidate). **Pin versions.**
- **[UNVERIFIED]** I couldn't confirm D1 support on Drizzle's batch page, which shows only Postgres ([batch-api](https://orm.drizzle.team/docs/batch-api)). D1's native `db.batch()` is documented on the D1 side.

## 4. Cron Triggers, Workflows and Queues for ingestion

**Cron Triggers** ([cron docs](https://developers.cloudflare.com/workers/configuration/cron-triggers/))
- Standard 5-field cron syntax, run in **UTC**, configured under `triggers.crons`, handled by `scheduled(controller, env, ctx)`.
- Not run automatically in local dev. Trigger manually through `/cdn-cgi/local/scheduled`.
- Changes take up to 15 minutes to propagate.
- CPU and account limits are in §2: a daily cron on Paid gets 15 min CPU, and wall-clock is capped at 15 min on both plans.

**Workflows** ([overview](https://developers.cloudflare.com/workflows/), [limits](https://developers.cloudflare.com/workflows/reference/limits/))
- Durable `step.do` steps with automatic retries, plus `step.sleep`. Available on Free and Paid.

| | Free | Paid |
|---|---|---|
| Steps per Workflow | 1,024 | 10k default, up to 25k |
| CPU per step | 10 ms | 30 s default, up to 5 min |
| Step wall-clock time | unlimited | unlimited |
| Persisted state per instance | 100 MB | 1 GB |
| Completed-instance retention | 3 days | 7 days default, up to 30 |
| Steps included | 3,000/day | 500k/mo, then $0.80 per 100k |

**Queues** ([limits](https://developers.cloudflare.com/queues/platform/limits/), [pricing](https://developers.cloudflare.com/workers/platform/pricing/))
- Messages up to 128 KB, batches of up to 100 messages, up to 100 retries.
- Consumers get 15 min wall-clock time and 30 s CPU (up to 5 min). `delaySeconds` can be up to 24 h.
- Free: 10k operations/day with fixed 24 h retention. Paid: 1M operations/month, then $0.40/M.

**Fit:** a daily cron starts one Workflow instance, with one step per job source (or per page). D1 writes go in batches. Queues only become worthwhile if fan-out needs parallel consumers. For a handful of public APIs, Workflows alone is simpler.

## 5. R2 (CV PDFs)

- Objects up to 5 TiB. Single-part uploads up to 5 GiB ([R2 limits](https://developers.cloudflare.com/r2/platform/limits/)).
- Uploads that go through a Worker are bound by the request body limit (100 MB on Free/Pro zones) ([limits](https://developers.cloudflare.com/workers/platform/limits/)).
- Free tier: 10 GB-month, 1M Class A ops and 10M Class B ops. Standard storage costs $0.0185/GB-month from 2027-01-01, and egress is free ([pricing](https://developers.cloudflare.com/workers/platform/pricing/)).
- Keep the bucket private and serve files through a Worker route that checks the session.
- **[UNVERIFIED]** presigned-URL specifics were not on the limits page.

## 6. KV and rate limiting

**KV** ([KV limits](https://developers.cloudflare.com/kv/platform/limits/), [pricing](https://developers.cloudflare.com/workers/platform/pricing/))
- Values up to 25 MiB and keys up to 512 bytes. At most 1 write per second to the same key.
- Free: 100k reads/day and 1k writes/day.
- OpenNext advises against KV for its incremental cache because KV "is eventually consistent" ([caching](https://opennext.js.org/cloudflare/caching)).
- Good uses: config or feature flags. Bad uses: sessions or counters.

**Rate Limiting binding** ([docs](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/), [GA changelog](https://developers.cloudflare.com/changelog/post/2025-09-19-ratelimit-workers-ga/))
- Configured with `simple.limit` and `simple.period`, where the period is 10 or 60 seconds. GA since 2025-09-19.
- Approximate, and counted per Cloudflare location. Use a Durable Object if you need strict limits.
- Useful for throttling AI endpoints per user.
- **[UNVERIFIED]** Free-plan availability and price aren't stated.

## 7. Preview deployments with GitHub

**Workers Builds** ([builds](https://developers.cloudflare.com/workers/ci-cd/builds/), [builds limits](https://developers.cloudflare.com/workers/ci-cd/builds/limits-and-pricing/))
- Connect a GitHub repo. Production-branch builds deploy. Every other branch gets a Preview, and the URL can be posted as a PR comment.
- Free: 3,000 build minutes/month, 1 concurrent build. Paid: 6,000 minutes/month, 6 concurrent builds.
- 20 min timeout and 8 GB memory on both plans.

**Version and Preview URLs** ([previews](https://developers.cloudflare.com/workers/configuration/previews/))
- Format: `<version|alias>-<worker>.<subdomain>.workers.dev`. Turned on with `preview_urls = true`.
- **Not available for Workers that implement Durable Objects.**
- They work on `workers.dev` only, not custom domains.
- Logs for Version URLs don't appear in Workers Logs or `wrangler tail`.
- They **run against production resources** and are **public by default**. Protect them with Cloudflare Access.
- **[UNVERIFIED]** Whether Workers Builds "Previews" are exactly the same mechanism as Version URLs; the builds page only says "Preview URL".

## 8. Secrets

Source: [secrets](https://developers.cloudflare.com/workers/configuration/secrets/).
- **Adding them:** `wrangler secret put KEY` deploys immediately. `wrangler versions secret put` lets you stage a secret for gradual rollout. The dashboard and `--secrets-file` also work.
- **Local development:** use `.dev.vars` or `.env`, and gitignore both.
- **Reading them in code:** `env.KEY`, `import { env } from 'cloudflare:workers'`, or `process.env` with `nodejs_compat`.
- Never put sensitive values in `vars`.
- Cloudflare Secrets Store handles account-wide secrets, for example API keys shared by the Next.js and ingestion workers.
- OpenNext uses `NEXTJS_ENV` in `.dev.vars` to choose which `.env*` file to load ([get-started](https://opennext.js.org/cloudflare/get-started)).

## 9. i18n (EN/IT) with next-intl

- **Without i18n routing,** next-intl works purely in app code. The locale comes from a cookie in `i18n/request.ts`, which needs no middleware ([next-intl App Router](https://next-intl.dev/docs/getting-started/app-router)).
- **With i18n routing** (`/en/…`, `/it/…`), the proxy/middleware handles locale negotiation and redirects. Without it, a locale prefix is required and the server can't negotiate the locale ([next-intl proxy](https://next-intl.dev/docs/routing/middleware)).
- **Next.js 16 constraints:** `middleware` is deprecated and renamed `proxy`, and "Proxy defaults to the Node.js runtime" with no `runtime` override allowed ([Next.js proxy](https://nextjs.org/docs/app/api-reference/file-conventions/proxy)). Combined with OpenNext's experimental Node Proxy support, this is why I recommend **cookie-based next-intl with no proxy**.
- **[UNVERIFIED]** I found no official next-intl doc that addresses Cloudflare Workers specifically.

## Sources

- https://opennext.js.org/cloudflare
- https://opennext.js.org/cloudflare/get-started
- https://opennext.js.org/cloudflare/caching
- https://opennext.js.org/cloudflare/troubleshooting
- https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/
- https://developers.cloudflare.com/workers/framework-guides/web-apps/opennext/
- https://github.com/cloudflare/vinext
- https://blog.cloudflare.com/vinext-nextjs-on-vite/
- https://developers.cloudflare.com/workers/platform/limits/
- https://developers.cloudflare.com/workers/platform/pricing/
- https://developers.cloudflare.com/d1/platform/limits/
- https://developers.cloudflare.com/d1/reference/time-travel/
- https://developers.cloudflare.com/d1/reference/migrations/
- https://developers.cloudflare.com/workers/configuration/cron-triggers/
- https://developers.cloudflare.com/workflows/
- https://developers.cloudflare.com/workflows/reference/limits/
- https://developers.cloudflare.com/queues/platform/limits/
- https://developers.cloudflare.com/r2/platform/limits/
- https://developers.cloudflare.com/kv/platform/limits/
- https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/
- https://developers.cloudflare.com/changelog/post/2025-09-19-ratelimit-workers-ga/
- https://developers.cloudflare.com/workers/ci-cd/builds/
- https://developers.cloudflare.com/workers/ci-cd/builds/limits-and-pricing/
- https://developers.cloudflare.com/workers/configuration/previews/
- https://developers.cloudflare.com/workers/configuration/secrets/
- https://orm.drizzle.team/docs/connect-cloudflare-d1
- https://orm.drizzle.team/docs/get-started/d1-new
- https://orm.drizzle.team/docs/batch-api
- https://next-intl.dev/docs/getting-started/app-router
- https://next-intl.dev/docs/routing/middleware
- https://nextjs.org/docs/app/api-reference/file-conventions/proxy
- Non-primary, corroboration only: https://github.com/psatomas/psatomas.com/issues/44
