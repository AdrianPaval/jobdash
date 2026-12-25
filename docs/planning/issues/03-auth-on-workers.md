Type: research
Status: resolved
Blocked by:
Map: ../map.md

# Research: Auth library for Next.js on Workers + D1

## Question

Which auth library best fits Next.js on Cloudflare Workers with D1, supporting email+password, GitHub OAuth, invite-code-gated signup, roles (owner/guest), sessions, password hashing within Workers CPU limits, CSRF, and account deletion? Compare current options (e.g. Better Auth, Auth.js v5, others) on Workers compatibility, D1/Drizzle adapters, maintenance status, and security defaults. Recommend one.

Findings: [research/03-auth-on-workers.md](../research/03-auth-on-workers.md)

## Answer

- **Recommendation:** use **Better Auth** (v1.7.x, MIT, actively maintained; Vercel acquired it in July 2026) with the Drizzle adapter (`provider: "sqlite"`) on D1.
- **Why it fits:** it covers email+password (scrypt), GitHub OAuth, sessions stored in the DB, CSRF/origin checks, rate limiting, roles via the admin plugin, account deletion with hooks, and invite gating via `hooks.before` and `databaseHooks.user.create.before`.
- **Rejected:** Auth.js is maintenance-only under Better Auth (v5 is still beta). Its Credentials provider is JWT-only and does no hashing. Lucia was deprecated in March 2025.
- **Hosting cost:** you need **Workers Paid**. scrypt does not fit in the Free plan's 10 ms CPU limit. Paid gives 30 s by default. Hashing runs natively through `node:crypto` scrypt on workerd.
- **Required config:**
  - `rateLimit.storage: "database"`
  - `ipAddressHeaders: ["cf-connecting-ip"]`
  - keep the Drizzle adapter's `transaction: false` (D1 has no transactions)
- **Still to check:** scrypt CPU time on a live Worker, invite-cookie access during GitHub signup, and cascade deletes.
- Details: [research/03-auth-on-workers.md](../research/03-auth-on-workers.md)
