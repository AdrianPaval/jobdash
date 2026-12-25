# 0013. Secrets per Worker per environment

- Status: Accepted (2026-12-25: `web` Previews take their secrets from `wrangler preview base-config secret put`, and production is each Wrangler file's top level, per [0010](0010-environments.md))
- Date: 2026-12-23

## Context

The two Workers barely share secrets. `web` holds the auth secret, GitHub OAuth credentials and AI provider keys; `ingest` holds source API keys (e.g. Jooble). Source: [research 01 §8](../planning/research/01-cloudflare-nextjs-platform.md).

## Decision

- Secrets set per Worker and per environment with `wrangler secret put --env preview|production`.
- **No Cloudflare Secrets Store.**
- Locally: `.dev.vars` (gitignored) plus a committed **`.dev.vars.example`** listing every key name with no values, except harmless defaults such as `APP_ENV=local`.
- Sensitive values never go in `vars`.

## Alternatives considered

- **Secrets Store.** Rejected: almost nothing is shared, so it adds a moving part for no gain.

## Consequences

- Rotating a key touches only the Worker that uses it.
