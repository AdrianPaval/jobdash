Type: research
Status: resolved
Blocked by:
Map: ../map.md

# Research: Next.js on Cloudflare — platform capabilities and limits

## Question

What does running Next.js (App Router) on Cloudflare look like in Dec 2026, and what limits shape the architecture? Cover: OpenNext Cloudflare adapter (supported Next.js features, caveats), D1 (size/row/query limits, migrations, Drizzle support, backups/time travel), Cron Triggers (frequency, CPU/duration limits for a daily ingestion job), Queues/Workflows for fan-out ingestion, R2 for files (CV PDFs), KV/rate limiting options, Workers Free vs Paid plan limits and price, preview deployments with GitHub, secrets management, and i18n (next-intl or equivalent) compatibility on Workers.

Findings: [research/01-cloudflare-nextjs-platform.md](../research/01-cloudflare-nextjs-platform.md)

## Answer

- Budget for Workers Paid ($5/mo). Free gives 10 ms CPU per request or cron run and 50 subrequests, which is too little for Next.js SSR and ingestion. Paid's included usage covers everything else here.
- Adapter: OpenNext (`@opennextjs/cloudflare`) on Next.js 16. Cloudflare now recommends vinext for new apps, but vinext reached 1.0 only in Sep 2026 and its README says "use with caution". Keep vinext as a fallback to check with a spike.
- No `proxy.ts`. In Next 16 Proxy is always Node.js, and OpenNext supports that only experimentally. Use next-intl without i18n routing (locale in a cookie) and check auth in layouts and Server Functions.
- D1 + Drizzle: 10 GB per database and 1,000 queries per invocation on Paid. Max 100 bound parameters per query, so chunk inserts and use `db.batch()`. Time Travel restore covers 30 days free. Generate migrations with `drizzle-kit generate` and apply them with `wrangler d1 migrations apply`.
- Ingestion: a separate Worker with a daily Cron Trigger (UTC) starts a Workflow with one durable step per source. R2 stores CVs. The Rate Limiting binding throttles AI calls.
- Previews: Workers Builds with GitHub. Version URLs hit production resources, are public, and are disabled if the Worker has Durable Objects. Use a separate preview database/bucket and Cloudflare Access.
- Full findings: [research/01-cloudflare-nextjs-platform.md](../research/01-cloudflare-nextjs-platform.md)
