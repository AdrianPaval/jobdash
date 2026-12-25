# 0001. Run on Cloudflare Workers Paid from day one

- Status: Accepted
- Date: 2026-12-23

## Context

The hosting budget is about $0–5/month. Workers Free allows 10 ms CPU per request and per cron run and 50 subrequests. Next.js SSR renders are reported at 13–80 ms CPU, and Better Auth's scrypt password hashing alone exceeds 10 ms. Workers Paid ($5/month minimum) allows 30 s CPU per request (up to 5 min), 15 min CPU for hourly-or-slower crons, 10,000 subrequests, and includes D1, Workflows and request volume far beyond this app's needs. Sources: [research 01 §2](../planning/research/01-cloudflare-nextjs-platform.md), [research 03 §1](../planning/research/03-auth-on-workers.md).

## Decision

Use Workers Paid from the first deploy. Nothing else in the design may exceed the plan's included usage; the only other recurring cost is the production domain (see [0010](0010-environments.md)).

## Alternatives considered

- **Start on Free, upgrade later.** Rejected: SSR and sign-in would fail with CPU errors (1102) during building, producing confusing failures that aren't real bugs.

## Consequences

- The $5 plan is the whole hosting budget. Every later design choice is checked against Paid's included usage.
- After upgrading, redeploy: versions deployed before the upgrade keep the old CPU default.
