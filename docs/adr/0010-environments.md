# 0010. Three environments: local, preview, production

- Status: Accepted (preview mechanism and seed amended by [0024](0024-testing-strategy.md); 2026-12-25: production starts on `workers.dev`, per [Choose the app's name and domain](../planning/issues/36-name-and-domain.md))
- Date: 2026-12-23

## Context

Version/preview URLs run against **production bindings by default** and are **public by default**. Real job APIs and real AI calls cost quota or money. Source: [research 01 §7](../planning/research/01-cloudflare-nextjs-platform.md).

## Decision

**Local**
- `next dev` with `initOpenNextCloudflareForDev()`, local D1 and R2 (Miniflare).
- `wrangler dev` for `ingest`, with the cron fired by hand (`/cdn-cgi/local/scheduled`) against **recorded fixture responses** from each source.
- AI uses the **AI SDK mock model** by default; an env flag opts into real calls. Tests also use the mock (opt-in live contract tests: [0024](0024-testing-strategy.md)).

**Preview** (one shared environment, no per-PR databases)
- Its own D1 (`…-preview`, `weur`) and R2 bucket (EU) through Wrangler environments.
- Migrations applied on every preview deploy, plus a deterministic **seed script** (`pnpm db:seed`, [0024](0024-testing-strategy.md)): the fixture catalog generator (~300 fictional postings/jobs), the owner bootstrap, fake users, and `seedSandbox` for the fake guest ([0023](0023-recruiter-sandbox-and-guest-lifetime.md)).
- **How previews are served (amended by [0024](0024-testing-strategy.md)):** `web` gets a **Worker Preview** per PR (`wrangler preview --env preview --name pr-<n>`) bound to the preview D1/R2 and the separately named preview ingest Workflow; `ingest` is deployed once to the `preview` Wrangler environment (`wrangler deploy --env preview`). Version URLs are not used (Cloudflare advises against them for PR testing). Verified in Phase 0, so the fallback (`deploy --env preview` for both Workers) isn't used; see Verified below.
- The preview `ingest` Worker has **no cron**; it is triggered manually. It reads the recorded fixtures, like every run outside production (2026-12-27), so no real posting text reaches a preview or its CI logs.
- **Cloudflare Access** (login with the owner's Cloudflare account; see Verified) in front of all preview URLs, plus a **Service Auth** policy for CI's Access service token (Playwright smoke suite, [0024](0024-testing-strategy.md)).
- AI calls are real but go through a **separate AI Gateway** with a ~$2/month cap, forced to the cheap tier.

**Production**
- A **custom domain** bought through Cloudflare Registrar (~$10/year). The name is chosen later. Until then production runs on its `workers.dev` address, and the domain is in place before the first real invite.
- Recruiters only ever see production, through invite and sandbox accounts.

## Verified (2026-12-25)

- **`wrangler preview` serves OpenNext's build output: yes.** The page, its static files and all of ADR 0015's headers came back from a Preview address (Wrangler 4.177.0, OpenNext 1.21.2, Next.js 16.5.3).
- **A Preview binds to the preview resources: yes.** `/api/health` read the preview D1 and R2, and a run started from the Preview completed in `jobdash-ingest-preview`.
- **Different from the plan:**
  - Previews are configured by a `previews` block in `apps/web/wrangler.jsonc`, so the command is `wrangler preview --name pr-<n>`, without `--env preview`. Production is the top level of both Wrangler files.
  - A Preview answers only after its Worker has been deployed once, and needs `preview_urls: true`. `preview_urls` also gives each production version its own address, so Access has to cover those too.
  - Access is switched on from the `jobdash-web` Worker ("Previews only"), which adds a policy for members of the Cloudflare account. This replaces the planned email PIN: the account has one member, the owner. The `CI` policy (Service Auth) lets the `jobdash-ci` token in.
- **Access covers both kinds of address: yes.** A stranger is sent to the login page on a Preview and on a production version address; the production address itself stays public.
  - Sign-in accepts a Preview's address through `PREVIEW_HOSTS`, a pattern for `pr-<n>` addresses only (2026-12-26). GitHub's side is in [0006](0006-better-auth.md).
  - Secrets for Previews are set with `wrangler preview base-config secret put` (amends [0013](0013-secrets-per-worker-per-env.md)).

## Alternatives considered

- **A separate staging environment.** Rejected: preview covers it for a solo project.
- **Per-PR preview databases.** Rejected: overkill.
- **Production on `*.workers.dev` for good.** Rejected: free, but looks unfinished on a CV. Fine while only the owner uses it.

## Consequences

- Fixture responses and the seed script are maintained alongside the code.
- Total recurring cost: $5/month plan + ~$0.85/month domain, plus AI spend under its caps.
