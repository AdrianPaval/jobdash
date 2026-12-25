# Research: Auth library for Next.js on Cloudflare Workers + D1

Ticket: [issues/03-auth-on-workers.md](../issues/03-auth-on-workers.md). Researched 2026-12-22 against primary sources: official docs, GitHub source, the npm registry, Cloudflare docs and OWASP.

## Summary and recommendation

**Use Better Auth (v1.7.x, MIT) with its Drizzle adapter (`provider: "sqlite"`) on D1, and run on the Workers Paid plan.**

- **Coverage.** Better Auth is the only maintained option that covers the whole brief out of the box: email and password with built-in hashing, GitHub OAuth, DB-backed sessions, CSRF and origin checks, rate limiting, roles through the admin plugin, account deletion with hooks, and server-side hooks that can gate signup on an invite code.
- **Auth.js is maintenance-only.** Auth.js is now run by the Better Auth team. That team recommends Better Auth for new projects ([blog](https://better-auth.com/blog/authjs-joins-better-auth)). Auth.js v5 is still a beta on npm (`5.0.0-beta.32`, last published 2026-07-20) ([npm registry](https://registry.npmjs.org/next-auth)).
- **Lucia is deprecated.** Lucia was deprecated in March 2025 ([lucia-auth.com](https://lucia-auth.com/)).
- **Plan requirement.** Password hashing is the hard constraint. Better Auth uses scrypt, which the Workers Free plan's 10 ms CPU cap cannot accommodate. Workers Paid allows 30 s by default ([CF limits](https://developers.cloudflare.com/workers/platform/limits/)). Budget about $5/month for Workers Paid. **Unverified:** that plan's price, and an actual scrypt timing measurement. Both still need checking.
- **Required config.**
  - Set `rateLimit.storage: "database"`. The default in-memory store is per-isolate on Workers.
  - Set `advanced.ipAddress.ipAddressHeaders: ["cf-connecting-ip"]`.
  - Leave the Drizzle adapter's `transaction` setting at its default of `false`. D1 cannot run `db.transaction()`.

## Comparison

| Criterion | **Better Auth 1.7.31** | **Auth.js v5 (next-auth 5.0.0-beta.32)** | **Lucia / DIY (Oslo-style)** |
|---|---|---|---|
| Maintenance | Active. Latest release 2026-12-18 ([npm](https://registry.npmjs.org/better-auth)). Acquired by Vercel 2026-07-07, stays MIT ([Vercel](https://vercel.com/blog/vercel-acquires-better-auth)) | Security patches and urgent fixes only ([blog](https://better-auth.com/blog/authjs-joins-better-auth)). v5 still beta; stable is v4.24.15 | Library deprecated March 2025. Now a guide plus a single-file reference ([lucia-auth.com](https://lucia-auth.com/)) |
| Workers compatibility | Needs `nodejs_compat`, which is on by default from compat date 2026-08-04 ([CF guide](https://better-auth.com/docs/guides/cloudflare)). Hashing uses native `node:crypto` scrypt under both the `workerd` and `node` conditions (see Detail) | Runs on edge runtimes. Credentials provider leaves hashing to you | You write it all |
| D1 / Drizzle | Drizzle adapter with `provider: "sqlite"`; the CLI generates the schema ([docs](https://www.better-auth.com/docs/adapters/drizzle)). Kysely path supports D1 ([docs](https://www.better-auth.com/docs/concepts/database)) | `@auth/d1-adapter` (you run migrations yourself, table prefix fixed) ([docs](https://authjs.dev/getting-started/adapters/d1)). A Drizzle adapter also exists | Your own Drizzle schema |
| Email + password | Built in. scrypt; 8 to 128 chars by default; custom `hash`/`verify` allowed ([docs](https://www.better-auth.com/docs/authentication/email-password)) | Credentials provider: **no hashing, no rate limiting, no reset** included ([docs](https://authjs.dev/getting-started/authentication/credentials)). **JWT sessions only** ([source](https://raw.githubusercontent.com/nextauthjs/next-auth/main/packages/core/src/providers/credentials.ts)) | DIY |
| GitHub OAuth | Built in. `disableSignUp` / `disableImplicitSignUp` available per provider ([docs](https://www.better-auth.com/docs/concepts/oauth)) | Built in | DIY (e.g. Arctic) |
| Invite-gated signup | `hooks.before` on `/sign-up/email` ([docs](https://www.better-auth.com/docs/concepts/hooks)). `databaseHooks.user.create.before` can return `false` or throw ([docs](https://www.better-auth.com/docs/concepts/database)) | `signIn` callback (not researched in depth) | DIY |
| Roles (owner/guest) | Admin plugin: `role` field, custom roles through access control, ban, impersonation ([docs](https://www.better-auth.com/docs/plugins/admin)) | You add a role to the JWT or session through callbacks | DIY |
| Sessions | Stored in the DB by default. 7-day expiry; revoke one, others, or all ([docs](https://www.better-auth.com/docs/concepts/session-management)) | DB sessions, except JWT when Credentials is used | DIY |
| CSRF / cookies | Origin check against `trustedOrigins`, Fetch Metadata login-CSRF block, SameSite=Lax, httpOnly, Secure on https ([docs](https://www.better-auth.com/docs/reference/security)) | Double-submit CSRF token (not re-verified here) | DIY |
| Account deletion | `user.deleteUser.enabled` (off by default). Hard delete with password, fresh-session or email check; `beforeDelete`/`afterDelete` hooks ([docs](https://www.better-auth.com/docs/concepts/users-accounts)) | DIY | DIY |
| Rate limiting | On in production; 100 requests per 10 s; storage `memory`, `database` or `secondary-storage` ([docs](https://www.better-auth.com/docs/reference/options)) | None | DIY |

Clerk, OpenAuth and other hosted options were not evaluated. They keep user data outside D1, which conflicts with a self-owned portfolio app.

## Detail

### 1. Password hashing within Workers CPU limits (the key risk)

- **Better Auth's hashing parameters.** Better Auth hashes through `@better-auth/utils/password` ([source](https://raw.githubusercontent.com/better-auth/better-auth/main/packages/better-auth/src/crypto/password.ts)). It uses scrypt with **N=16384, r=16, p=1, dkLen=64**, NFKC-normalizes the password, and stores the hash as `salt:hex` ([source](https://raw.githubusercontent.com/better-auth/utils/main/src/password.node.ts)).
- **Which implementation runs.** The published `@better-auth/utils@0.5.3`, which `better-auth@1.7.31` depends on, maps both the `workerd` and `node` export conditions to `password.node`. That file uses native `node:crypto.scrypt`. Only the default condition falls back to pure-JS `@noble/hashes` scrypt ([source](https://raw.githubusercontent.com/better-auth/utils/main/src/password.ts)). I checked this in the registry metadata (`npm view`-equivalent fetch of `registry.npmjs.org/@better-auth/utils/latest`).
- **How the conditions reach OpenNext.** Next.js bundles packages with Node conditions. OpenNext ≥1.20.15 applies the `workerd` entrypoint to packages listed in `serverExternalPackages` ([OpenNext](https://opennext.js.org/cloudflare/howtos/workerd)). **Either path gives the native implementation.**
- **Workers support.** Workers supports all of `node:crypto` except a short list that includes `argon2`. scrypt and pbkdf2 are not on that list, so they are supported. This is an inference from the exceptions list ([CF node:crypto](https://developers.cloudflare.com/workers/runtime-apis/nodejs/crypto/)).
- **CPU limits.** Free plan: 10 ms per request. Paid plan: 30 s by default, configurable up to 5 min. Memory: 128 MB per isolate ([CF limits](https://developers.cloudflare.com/workers/platform/limits/)).
  - **Unverified:** I found no official timing for this scrypt cost on Workers.
  - Community reports describe "exceeded CPU time limit" errors on sign-up and sign-in with Better Auth plus D1 ([Answer Overflow thread](https://answeroverflow.com/m/1344293536778031144); not a primary source).
  - Treat the Free plan as non-viable for password auth.
  - scrypt at these parameters uses about 32 MiB of memory (128·N·r). Concurrent logins share one isolate's 128 MB.
- **OWASP comparison.** OWASP's order of preference is Argon2id, then scrypt, then bcrypt, then PBKDF2 (when FIPS is needed). Its scrypt minimum is N=2^17, r=8, p=1, or equivalents such as N=2^15, r=8, p=3 or N=2^14, r=8, p=5. For PBKDF2-HMAC-SHA256 it gives 600,000 iterations ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)).
  - Better Auth's N=2^14, r=16, p=1 works out to roughly a third of OWASP's minimum cost (N·r·p = 2^18, against 3·2^18 for the 32 MiB OWASP row). That is my own arithmetic.
  - Acceptable for a low-value, invite-only demo app.
  - You can raise the cost through custom `hash`/`verify` if CPU budget allows.
- **Alternatives ruled out:**
  - Argon2 is not available in Workers `node:crypto`.
  - PBKDF2 via WebCrypto is reportedly capped at 100,000 iterations on Workers. **Unverified:** that cap comes from a blog report only ([lord.technology](https://lord.technology/2024/02/21/hashing-passwords-on-cloudflare-workers.html)), and I found no Cloudflare doc stating it. 100,000 iterations is also well below OWASP's 600k.

### 2. D1 specifics

- **No transactions.** D1 does not support `db.transaction()` through Drizzle. The issue is still open, and the suggested workaround is `db.batch` ([drizzle-orm#2463](https://github.com/drizzle-team/drizzle-orm/issues/2463)).
- **Better Auth's adapter avoids them by default.** The Drizzle adapter's `transaction` option **defaults to `false`**, which runs operations sequentially. Its other internal `db.transaction` calls run only for `provider === "mysql"` ([source](https://raw.githubusercontent.com/better-auth/better-auth/main/packages/drizzle-adapter/src/drizzle-adapter.ts), main branch). **Do not enable `transaction: true` on D1.**
- **Binding access.** In OpenNext, the D1 binding comes from `getCloudflareContext().env` ([OpenNext bindings](https://opennext.js.org/cloudflare/bindings)). The Better Auth instance therefore likely needs to be built lazily or per request so it can receive `env.DB`. The Cloudflare guide warns only against module-scope clients that hold connections ([CF guide](https://better-auth.com/docs/guides/cloudflare)). D1 is binding-based, so the exact pattern is an implementation detail to prototype.
- **Secondary storage.** Do not use Workers KV for Better Auth `secondaryStorage`, because KV is eventually consistent ([CF guide](https://better-auth.com/docs/guides/cloudflare)). Keep sessions in D1, which is the default.

### 3. Invite-code-gated signup and roles

- **Email signup.** A `hooks.before` middleware on `/sign-up/email` reads `ctx.body` and throws `APIError` when the code is invalid ([hooks](https://www.better-auth.com/docs/concepts/hooks)).
- **GitHub signup.** `databaseHooks.user.create.before` runs for every user creation, so it catches OAuth signups too. Returning `false` aborts; throwing `APIError` surfaces an error ([database](https://www.better-auth.com/docs/concepts/database)).
  - Set `disableImplicitSignUp` on GitHub so new users can only be created when sign-in passes `requestSignUp: true` ([oauth](https://www.better-auth.com/docs/concepts/oauth)).
  - **Unverified:** whether the database hook's `ctx` exposes request cookies, which would let it read an invite cookie set earlier. Prototype this.
  - Fallback: the owner pre-creates guest accounts with the admin plugin.
- **Roles.** Admin plugin: `defaultRole` is `user`, with custom roles through `createAccessControl`. Map owner to `admin` (or use `adminUserIds`) and guest to `user` ([admin](https://www.better-auth.com/docs/plugins/admin)). Use ban and session revocation to cut off a recruiter's access.

### 4. Security defaults worth keeping or adjusting

- **CSRF.** Origin validation is on. Do not set `disableCSRFCheck` or `disableOriginCheck`. Direct `auth.api` calls from your own server actions **skip** the handler's origin checks, so validate those yourself ([security](https://www.better-auth.com/docs/reference/security)).
- **Secrets and URL.** Set `BETTER_AUTH_SECRET` (≥32 high-entropy chars) and `BETTER_AUTH_URL`. `BETTER_AUTH_SECRETS` supports rotation ([installation](https://www.better-auth.com/docs/installation)).
- **Client IP.** Workers requests have no `X-Forwarded-For`. Set `advanced.ipAddress.ipAddressHeaders: ["cf-connecting-ip"]`, or rate limits collapse into one bucket ([CF guide](https://better-auth.com/docs/guides/cloudflare)).
- **Rate-limit storage.** The default storage is `memory` ([options](https://www.better-auth.com/docs/reference/options)), which is per-isolate on Workers. Use `"database"`. That is my inference from the isolate model ([CF limits](https://developers.cloudflare.com/workers/platform/limits/)).
- **Account deletion.**
  - Enable `user.deleteUser`.
  - GitHub-only users have no password, so they need either email verification for deletion or a fresh session ([users-accounts](https://www.better-auth.com/docs/concepts/users-accounts)).
  - Use `beforeDelete` to purge app data such as sandbox job rows.
  - **Unverified:** whether sessions and accounts cascade on delete. Check the generated schema's foreign keys.

## Open items to verify during implementation

1. Measure scrypt CPU time per sign-in on a deployed Worker (Paid plan), and set `limits.cpu_ms` to fit.
2. Check whether `databaseHooks` `ctx` can read an invite cookie or header during a GitHub OAuth signup.
3. Check whether cascade deletes on sessions and accounts are present in the CLI-generated SQLite schema.
4. Confirm which export condition OpenNext uses for `@better-auth/utils` (both resolve to native scrypt, but check that the bundled build does not pull in `@noble/hashes`).

## Sources

- Better Auth docs: [email-password](https://www.better-auth.com/docs/authentication/email-password), [database](https://www.better-auth.com/docs/concepts/database), [session-management](https://www.better-auth.com/docs/concepts/session-management), [security](https://www.better-auth.com/docs/reference/security), [options](https://www.better-auth.com/docs/reference/options), [hooks](https://www.better-auth.com/docs/concepts/hooks), [oauth](https://www.better-auth.com/docs/concepts/oauth), [admin plugin](https://www.better-auth.com/docs/plugins/admin), [users-accounts](https://www.better-auth.com/docs/concepts/users-accounts), [drizzle adapter](https://www.better-auth.com/docs/adapters/drizzle), [installation](https://www.better-auth.com/docs/installation), [Cloudflare guide](https://better-auth.com/docs/guides/cloudflare)
- Better Auth source: [crypto/password.ts](https://raw.githubusercontent.com/better-auth/better-auth/main/packages/better-auth/src/crypto/password.ts), [utils password.ts](https://raw.githubusercontent.com/better-auth/utils/main/src/password.ts), [utils password.node.ts](https://raw.githubusercontent.com/better-auth/utils/main/src/password.node.ts), [utils package.json](https://raw.githubusercontent.com/better-auth/utils/main/package.json), [drizzle-adapter.ts](https://raw.githubusercontent.com/better-auth/better-auth/main/packages/drizzle-adapter/src/drizzle-adapter.ts)
- Announcements: [Auth.js is now part of Better Auth](https://better-auth.com/blog/authjs-joins-better-auth), [Vercel acquires Better Auth](https://vercel.com/blog/vercel-acquires-better-auth)
- npm registry: [better-auth](https://registry.npmjs.org/better-auth), [next-auth](https://registry.npmjs.org/next-auth), [@better-auth/utils](https://registry.npmjs.org/@better-auth/utils/latest), [@opennextjs/cloudflare](https://registry.npmjs.org/@opennextjs/cloudflare) (1.21.2, 2026-12-18)
- Auth.js: [credentials](https://authjs.dev/getting-started/authentication/credentials), [credentials.ts source](https://raw.githubusercontent.com/nextauthjs/next-auth/main/packages/core/src/providers/credentials.ts), [D1 adapter](https://authjs.dev/getting-started/adapters/d1)
- Lucia: [lucia-auth.com](https://lucia-auth.com/)
- Cloudflare: [Workers limits](https://developers.cloudflare.com/workers/platform/limits/), [node:crypto](https://developers.cloudflare.com/workers/runtime-apis/nodejs/crypto/)
- OpenNext: [workerd how-to](https://opennext.js.org/cloudflare/howtos/workerd), [bindings](https://opennext.js.org/cloudflare/bindings)
- Drizzle: [issue #2463 (D1 transactions)](https://github.com/drizzle-team/drizzle-orm/issues/2463)
- OWASP: [Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
- Secondary or unverified (flagged above): [Answer Overflow CPU thread](https://answeroverflow.com/m/1344293536778031144), [lord.technology PBKDF2 post](https://lord.technology/2024/02/21/hashing-passwords-on-cloudflare-workers.html)
