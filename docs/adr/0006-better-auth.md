# 0006. Better Auth on D1

- Status: Accepted (verified 2026-12-26, see Verified below)
- Date: 2026-12-23

## Context

Signup is invite-only with email+password and optional GitHub OAuth; there are owner and guest (recruiter sandbox) roles, plus account deletion. Auth.js is maintenance-only and its Credentials provider has no hashing, rate limiting or resets; Lucia is deprecated. Better Auth covers the whole brief. Its scrypt cost (N=2^14, r=16, p=1) is about a third of OWASP's minimum. D1 has no transactions. Source: [research 03](../planning/research/03-auth-on-workers.md).

## Decision

- **Better Auth** (pinned 1.7.x) with the **Drizzle adapter**: `provider: "sqlite"`, `transaction: false`.
- DB-backed sessions in D1; `rateLimit.storage: "database"`; `advanced.ipAddress.ipAddressHeaders: ["cf-connecting-ip"]`.
- **Admin plugin** for roles: owner = `admin`, guest = `user`.
- **Invite gating:** `hooks.before` on `/sign-up/email`, `databaseHooks.user.create.before` for every creation, and `disableImplicitSignUp` on GitHub. (2026-12-28: a small plugin of ours, `server/auth/invites.ts`, holds the first two.)
- **GitHub only says who someone is.** Its tokens and the profile picture aren't stored (2026-12-28).
- `user.deleteUser` enabled, with `databaseHooks.user.delete.before` purging app data. (Amended 2026-12-26: Better Auth's own `beforeDelete` runs only when users delete themselves. Replaced 2026-12-28: Better Auth deletes nobody. Its endpoints stay closed, and every deletion is `purgeUser` in `core/users`.)
- Keep CSRF and origin checks on. Server actions calling `auth.api` directly validate origin themselves.

## Alternatives considered

- **Auth.js v5.** Rejected: maintenance-only, still beta, JWT-only with Credentials.
- **Lucia / DIY.** Rejected: deprecated, and hand-rolled auth is a liability in a portfolio judged on security.
- **Hosted (Clerk etc.).** Rejected: user data would live outside D1.

## Consequences

- The weaker scrypt cost is an accepted, documented trade-off for a low-value invite-only app; it can be raised through custom `hash`/`verify` if the CPU budget allows.
- Better Auth's raw errors never reach the logs: a failed query's message holds emails, tokens and hashes. `safe-log.ts` in `web` strips them, for the logger and for the errors Better Auth would print itself.

## Verified (2026-12-26)

Better Auth 1.7.32. "Deployed" means a temporary Worker Preview built with OpenNext; the rest ran on local D1. Facts from the docs and source: [research for build 0.2](../planning/research/build-0.2-better-auth.md).

- **Hashing costs about 70 ms (deployed).** Measured from a browser as the time each extra hash adds to a request. A sign-in computes one hash, far below the 30 s CPU limit.
- **The bundle uses native `node:crypto` scrypt: yes.** It contains no JavaScript scrypt.
- **`databaseHooks` can read the invite cookie during GitHub sign-up: yes (deployed, with a real GitHub account).** The fallback isn't needed.
- **`twoFactor` and the `member` role work with the Drizzle adapter on D1: yes.**
- **Cascade deletes: yes** for `session`, `account` and `two_factor`. `verification` has no user column, so the delete hook clears it by value.
- **A hash made on the owner's computer verifies in the deployed Worker: yes.**
- **`create.after` can run a read plus a `db.batch()`: yes.** If it throws, the user exists but sign-up answers 500, so the hook must catch its own errors ([0023](0023-recruiter-sandbox-and-guest-lifetime.md)).
- **GitHub sign-in returns to each Preview's own address: yes (deployed).** The preview OAuth app registers `https://jobdash-app.workers.dev/api/auth/callback/github` with wildcard matching on, which is safe while every Worker on that subdomain is ours. Production has its own app, with one exact address.
