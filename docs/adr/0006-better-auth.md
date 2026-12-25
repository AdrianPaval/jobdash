# 0006. Better Auth on D1

- Status: Accepted, pending verification in Phase 0
- Date: 2026-12-23

## Context

Signup is invite-only with email+password and optional GitHub OAuth; there are owner and guest (recruiter sandbox) roles, plus account deletion. Auth.js is maintenance-only and its Credentials provider has no hashing, rate limiting or resets; Lucia is deprecated. Better Auth covers the whole brief. Its scrypt cost (N=2^14, r=16, p=1) is about a third of OWASP's minimum. D1 has no transactions. Source: [research 03](../planning/research/03-auth-on-workers.md).

## Decision

- **Better Auth** (pinned 1.7.x) with the **Drizzle adapter**: `provider: "sqlite"`, `transaction: false`.
- DB-backed sessions in D1; `rateLimit.storage: "database"`; `advanced.ipAddress.ipAddressHeaders: ["cf-connecting-ip"]`.
- **Admin plugin** for roles: owner = `admin`, guest = `user`.
- **Invite gating:** `hooks.before` on `/sign-up/email`, `databaseHooks.user.create.before` for every creation, and `disableImplicitSignUp` on GitHub.
- `user.deleteUser` enabled, with `beforeDelete` purging app data.
- Keep CSRF and origin checks on. Server actions calling `auth.api` directly validate origin themselves.

## Alternatives considered

- **Auth.js v5.** Rejected: maintenance-only, still beta, JWT-only with Credentials.
- **Lucia / DIY.** Rejected: deprecated, and hand-rolled auth is a liability in a portfolio judged on security.
- **Hosted (Clerk etc.).** Rejected: user data would live outside D1.

## Consequences

- The weaker scrypt cost is an accepted, documented trade-off for a low-value invite-only app; it can be raised through custom `hash`/`verify` if the CPU budget allows.
- **To verify in Phase 0:** scrypt CPU time per sign-in on a deployed Worker; whether `databaseHooks` can read an invite cookie during GitHub OAuth signup (fallback: owner pre-creates guest accounts); cascade deletes in the generated schema; the bundled build uses native `node:crypto` scrypt.
