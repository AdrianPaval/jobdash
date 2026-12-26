# Research for build 0.2: Better Auth 1.7.32 facts

Researched 2026-12-25 against primary sources: the Better Auth docs, the source of `better-auth` at tag `v1.7.32` (compared with 1.7.31) and its companion packages, `drizzle-orm` 0.45.4, and the GitHub and Cloudflare docs.

Markers:

- **SOURCE**: read in the package source at `v1.7.32`. The file and function are named; paths are relative to [`packages/better-auth/src`][src] unless they start with `packages/`.
- **UNVERIFIED**: inferred, or it needs a deployed run.

Nothing here was run or measured. Extends [research 03](03-auth-on-workers.md), which settles the choice of library, scrypt on Workers and D1's lack of transactions. Checked against ADRs [0006](../../adr/0006-better-auth.md), [0021](../../adr/0021-roles-capabilities-and-invites.md) and [0023](../../adr/0023-recruiter-sandbox-and-guest-lifetime.md).

## Summary

**Where the ADRs and the library disagree**

- **GitHub sign-in skips 2FA.** The plugin only challenges password sign-ins. ADR 0021's "owner has 2FA" needs a gate of our own (§4).
- **A session does not record that a second factor was passed.** `twoFactorEnabled` on the user says it is set up, not that it was used (§4).
- **Admin `removeUser` never calls `user.deleteUser.beforeDelete`.** Only self-deletion does. The purge must hang on `databaseHooks.user.delete.before`, or be our own function (§6).
- **GitHub linking by email fails for an unverified local account.** 0021's fallback, where the owner creates the account first, only works if that account has `emailVerified: true` (§3).
- **`disableImplicitSignUp` is not a gate.** The browser can ask for sign-up explicitly. `user.create.before` is the gate (§3).
- **One rate-limit rule per path.** 0021's two windows (5 in 10 minutes and 20 a day) cannot both be written as Better Auth rules, and no rule covers `auth.api` calls (§7).
- **An error thrown in `user.create.after` does fail the sign-up response**, though the user row stays. For 0023's "sign-up still succeeds", catch inside the hook (§2).
- **The owner's 12-hour session cannot be held by returning `false` from `session.update.before`.** That signs the owner out. Return the old expiry instead (§5).
- **The owner role can be granted by three admin endpoints**, not only the bootstrap (§6).

**What works as planned**

- **ADR 0006's cookie question: yes in source.** The create hook gets the full endpoint context during the GitHub callback, signed cookies included. Still prototype it on a deployed Preview.
- **Every way to create a user passes `user.create.before`**, apart from direct SQL (§3).
- **Preview addresses can work with one OAuth app.** Better Auth resolves its base URL per request, and GitHub OAuth apps now accept up to 10 callback URLs with optional wildcard matching (§1).
- **Versions fit.** Next.js 16.5.3, React 19.3.1, Drizzle ORM 0.45.4 and Drizzle Kit 0.31.11 are inside the peer ranges (§10).
- **No published advisory was found that lists 1.7.32 as affected** (§12).

## 1. Base URL and GitHub sign-in on preview addresses

**Better Auth side**

- `baseURL` takes a string or `{ allowedHosts, protocol?, fallback? }`. [Dynamic base URL][dyn]
- `allowedHosts` accepts exact hosts and `*` / `?` wildcards. `*` also crosses dots, so keep patterns narrow: name the Worker and the account subdomain in full, and use `*` only for the pull request number (SOURCE: `matchesHostPattern`).
- The host comes from the `Host` header. `x-forwarded-host` and `x-forwarded-proto` count only with `advanced.trustedProxyHeaders: true`. [1.7 upgrade guide][upgrade]
- An unknown host throws, unless `fallback` is set.
- **Every allowed host also becomes a trusted origin**, so all matching previews trust each other (SOURCE: `context/helpers.ts`, `resolveRequestContext`).
- The GitHub `redirect_uri` is built from the resolved base URL: `<host>/api/auth/callback/github` (SOURCE: `api/routes/sign-in.ts`, `signInSocial`).
- Cookies are host-only, `HttpOnly`, `SameSite=Lax`, `Path=/`. The `__Secure-` prefix and `Secure` apply with `advanced.useSecureCookies`, with `protocol: "https"`, or by default when `NODE_ENV` is production (SOURCE: `cookies/index.ts`).
- **Trap:** with a dynamic base URL and no `fallback`, `auth.api.*` needs `headers` that contain `host`, or it throws a 500, "Dynamic baseURL could not be resolved" (SOURCE: `api/to-auth-endpoints.ts`, `resolveDynamicContext`).

**GitHub side**

- An OAuth app can now register **up to 10 callback URLs**, each with **optional wildcard matching**. [Authorizing OAuth apps][gh-auth], [Creating an OAuth app][gh-create]
- With wildcard matching on, the host (not counting subdomains) and port must match, and the path must be the registered path or below it. With it off, the match is exact.
- Apps with a single callback from before 2026-08-03 have it on. **New apps must switch it on.**
- GitHub warns to enable it only if you control every subdomain and path. A callback on the account's `workers.dev` subdomain covers every Worker in that account, which is ours.
- `http://127.0.0.1` callbacks accept any port.

**What this suggests**

| Environment | Base URL                                           | OAuth app                                                                               |
| ----------- | -------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Production  | Static `APP_URL`                                   | Its own; one exact callback, wildcard off                                               |
| Previews    | `allowedHosts` with a narrow pattern, `https` only | Its own; callback `https://<account-subdomain>.workers.dev/api/auth/callback/github`, wildcard on |
| Local       | Static                                             | Its own, or a loopback callback on the preview app                                      |

- Take the exact preview host shape from `wrangler preview --json` output before writing the pattern.
- **Alternative, not recommended:** the `oAuthProxy` plugin sends every callback through production. All environments then share a secret that can assert identities to production, and it had a high-severity advisory, fixed in 1.7.7 ([GHSA-r4xp-prcw-77qf][ghsa-proxy]). [OAuth proxy docs][proxy]
- **UNVERIFIED:** that the `Host` header inside OpenNext on a Preview is the public host, and that the return from GitHub passes Cloudflare Access. It should: it is a browser navigation to a host that already has the Access cookie.

## 2. `databaseHooks.user.create`

SOURCE for this section: `db/with-hooks.ts` (`createWithHooks`), `api/routes/sign-up.ts`, `api/routes/callback.ts`, `oauth2/link-account.ts`, and `packages/core/src/context/`.

**The second argument**

- It is the full endpoint context: `headers`, `request`, `path`, `getSignedCookie`, `setSignedCookie`, `context`. `path` is `/sign-up/email` or `/callback/:id`.
- It is `null` outside an endpoint, for example in a seed script that calls the internal adapter. (1.7.31 gave `undefined`.)
- Called through `auth.api` without headers, it exists but has no cookies.

```ts
const c = ctx.context.createAuthCookie("invite_ticket", { maxAge: 1800 });
const ticket = await ctx.getSignedCookie(c.name, ctx.context.secret);
// string: valid; null: absent; false: bad signature
```

- A cookie cleared in the hook reaches the browser on both routes.

**Return values of `before`**

- `undefined` continues. `{ data }` merges into the row, so it can set `role`. `false` stops. **Never return `null`**: it crashes.
- Plugin hooks run first, then ours. The admin plugin has already set `role` to `defaultRole` by then, and ours wins.

**What the visitor sees**

| Hook result                          | `/sign-up/email`                        | GitHub callback                                         |
| ------------------------------------ | --------------------------------------- | ------------------------------------------------------- |
| `return false`                       | 400 `FAILED_TO_CREATE_USER`             | Redirect with `?error=unable_to_create_user`            |
| `throw new APIError(…, { code, … })` | That status and body                    | Redirect with `?error=<code>&error_description=<message>` |
| `APIError` without `code`            | That status and body                    | **Raw JSON at the callback URL**, so always set a code  |
| Any other error                      | 422 `FAILED_TO_CREATE_USER`             | `unable_to_create_user`                                 |

- The redirect goes to `errorCallbackURL`, then `onAPIError.errorURL`, then `<baseURL>/error`.
- With `autoSignIn: false` or `requireEmailVerification`, a 403 on email sign-up is hidden behind a generic success.

**`after`**

- It is awaited, but queued to the end of the operation, even with `transaction: false`.
- Email sign-up: it runs after the account, session and cookie exist. GitHub: after user and account, before the session.
- **If it throws, nothing is rolled back.** Email sign-up returns an error although the account works. GitHub redirects with an error, and the next sign-in succeeds. Catch and log inside the hook, and make the sandbox seed repeatable.

**Releasing a claimed invite**

- No hook fires when the user insert fails after `before` has claimed the invite. Options: `hooks.after` on `/sign-up/email` and `/callback/:id`, checking `ctx.context.returned` (it does not run for non-API errors), plus a clean-up of claims with no matching user.
- An existing email returns 422 `USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL` **before** the create hook. Without a ticket check in `hooks.before`, anyone can test which emails have accounts.
- New in 1.7: `user.validateUserInfo({ user, source })` runs before the create hook for every method. It can refuse but not change data.

## 3. Every route that creates a user

SOURCE: callers of `internalAdapter.createUser`. All of them go through `user.create.before`.

| Route                                              | Status here                                                              |
| -------------------------------------------------- | ------------------------------------------------------------------------ |
| `/sign-up/email`                                   | Used, gated by the hook                                                  |
| `/callback/github`                                 | Used, gated by the hook                                                  |
| `/sign-in/social` with an ID token                 | 404 for GitHub, `ID_TOKEN_NOT_SUPPORTED`                                 |
| `/admin/create-user`, `auth.api.createUser`        | Owner only over HTTP. **A server call without headers needs no session** |
| Anonymous, email OTP, magic link, phone, OAuth proxy, SIWE | Exist only if the plugin is installed                            |
| Raw SQL or the plain adapter                       | Bypasses hooks. This is the owner bootstrap                              |

- `emailAndPassword.disableSignUp` gives 400 `EMAIL_PASSWORD_SIGN_UP_DISABLED`. It does not affect admin create.
- `disableSignUp` on GitHub gives `?error=signup_disabled`. `disableImplicitSignUp` does too, **unless the client sends `requestSignUp: true`**, which anyone can.
- `role` and `banned` in a sign-up body give a 400. **Our own user columns need `input: false`**, or users can set them through sign-up and `/update-user`.
- **Linking.** GitHub sign-in with the email of an existing account links only if GitHub reports the email as verified **and** the local row has `emailVerified: true`. Otherwise it returns `error=account_not_linked` (SOURCE: `handleOAuthUserInfo`, `requireLocalEmailVerified`). A signed-in user can still link explicitly through `/link-social`.
- The GitHub provider uses the public profile email when there is one, not always the primary email (SOURCE: `packages/core/src/social-providers/github.ts`).

## 4. The `twoFactor` plugin

[Docs][2fa]. SOURCE: `plugins/two-factor/`.

**Schema**

- `user.twoFactorEnabled`: boolean, default false, not settable by the client.
- Table `twoFactor`: `id`, `secret`, `backupCodes`, `userId` (cascades from user), `verified` (default true), `failedVerificationCount` (default 0), `lockedUntil`.

**Enrolment**

1. `/two-factor/enable` with the password returns the TOTP URI and backup codes. The row is unverified and the user flag is still false.
2. `/two-factor/verify-totp` with a code sets the flag and replaces the session.

- Leave `skipVerificationOnEnable` off. A GitHub-only user cannot enrol unless `allowPasswordless` is set.

**Sign-in**

- A correct password returns 200 `{ twoFactorRedirect: true, twoFactorMethods: ["totp"] }` and a signed `two_factor` cookie, valid for 10 minutes. The session cookie is removed from the response.
- **A session row is created and then deleted before the second factor.** Session create hooks therefore fire on the password alone. Do not record "last active" there.
- A correct code creates the real session.

**Gaps to close ourselves**

- **Only `/sign-in/email`, `/sign-in/username` and `/sign-in/phone-number` are challenged.** The docs say the same for social sign-in. Refuse an admin session in `session.create.before` when `ctx.path` is `/callback/:id`, and disable or ignore GitHub linking for the owner.
- **Mark the session.** Add a session field (`input: false`, no default) and set it in `session.create.before` when `ctx.path` is `/two-factor/verify-totp` or `/two-factor/verify-backup-code`. Require it in the `(admin)` area.
  - Verifying again while signed in creates no session, so it does not set the marker.
  - A trusted device signs in on `/sign-in/email`, so it gets no marker, which is what we want.
- **Trusted devices cannot be switched off.** The client opts in with `trustDevice: true`, for 30 days. Reject that field in `hooks.before` on the verify paths.
- **`/two-factor/disable` needs only the password.** Block it for admins in `hooks.before`; `disabledPaths` would block it for everyone.

**Limits**

- 5 attempts per challenge, then 400. 10 failures in a row lock the account for 15 minutes with 429 `ACCOUNT_TEMPORARILY_LOCKED`. Neither applies to a caller who is already signed in.
- 10 backup codes, single use, stored encrypted by default.

## 5. Session lifetimes per role

SOURCE: `api/routes/session.ts`, `db/internal-adapter.ts`. [Session docs][session]

There is no per-role setting. Set the global `expiresIn` to 7 days and `updateAge` to 1 day, then override for the owner:

- **`session.create.before(session, ctx)`**: look the user up; for an admin return `{ data: { expiresAt: createdAt + 12 h } }`. `createdAt` survives the session swap at 2FA enrolment, so the 12 hours hold.
- **`session.update.before(data, ctx)`**: `data` has only the new expiry, not the user. Read `ctx.context.session`. For an admin return `{ data: { expiresAt: <current expiry> } }`. **Returning `false` deletes the cookie and answers 401.**
- A 12-hour session always looks due for refresh against a 7-day setting, so each session read costs one D1 write. Read it with `query: { disableRefresh: true }` in the owner's area.
- The owner's cookie still says 7 days. This is harmless, because the database row decides.
- **Leave `cookieCache` off** (the default). It would serve a stale role, ban or expiry.
- "Signed in within 15 minutes" maps to `session.freshAge: 900`, which is based on `createdAt`. It covers only some built-in endpoints (unlinking an account, deleting without a password), so our own actions need their own check.
- `rememberMe: false` gives a 1-day session. The client controls it, so it is not a security limit.

## 6. The `admin` plugin

[Docs][admin]. SOURCE: `plugins/admin/`.

**Roles**

- `createAccessControl` comes from `better-auth/plugins/access`; `defaultStatements` and `adminAc` from `better-auth/plugins/admin/access`. Pass `admin({ ac, roles: { admin, member, user }, defaultRole: "user" })`.
- Passing `roles` replaces the defaults, so list all three. Leave `impersonate` out of the admin role.
- Role names are checked only in the admin endpoints. The database column is plain nullable text, and hooks can write anything.

**Closing endpoints**

- `disabledPaths` matches exact paths, with no wildcards, and answers 404. **It covers HTTP only**; `auth.api.*` still works.
- Admin endpoints do not check 2FA. Close every one the app does not call from the browser.

| Path                                                  | Why close it                                           |
| ----------------------------------------------------- | ------------------------------------------------------ |
| `/admin/impersonate-user`, `/admin/stop-impersonating` | ADR 0021                                              |
| `/admin/set-role`, `/admin/create-user`, `/admin/update-user` | Can grant `admin`; `update-user` can change an email |
| `/admin/set-user-password`                            | The owner never sets a password                        |
| `/admin/remove-user`                                  | Skips `beforeDelete`                                   |

**Banned sign-in**

- The check runs in the plugin's `session.create.before`, so only **after a correct password**: 403 `BANNED_USER`. A wrong password or unknown email gives 401 `INVALID_EMAIL_OR_PASSWORD`. GitHub redirects with `error=BANNED_USER`.
- The two answers therefore differ in status, code and message. To make them equal:
  - Replacing the error in `hooks.after` changes the body but **keeps the 403** (SOURCE: `api/dispatch.ts`).
  - Rewrite the response in the route handler around `auth.handler`, or place a small plugin of ours **before** `admin()` that throws the generic 401 first. The order is inferred from source: **UNVERIFIED**, prototype it.
- Unknown emails are hashed too, so timing is close. Not measured.
- Banning deletes all of the user's sessions.

## 7. Rate limiting in D1

[Docs][rate]. SOURCE: `api/rate-limiter/`, `api/index.ts`.

- `storage: "database"` adds a table `rateLimit`: `id`, `key` (unique), `count`, `lastRequest`. The key is `<ip>|<path>`.
- It is on by default only in production. Set `enabled: true` explicitly.
- Set `advanced.ipAddress.ipAddressHeaders` to `cf-connecting-ip`. Without a trusted IP, all callers share one bucket per path.
- Defaults: 100 per 10 s; 3 per 10 s on sign-in, sign-up, change-password and two-factor paths; 3 per 60 s on password-reset requests.
- `customRules` override these by exact path or wildcard, with one `{ window, max }`, `false`, or a function. **Only one rule applies to a request.**
- **The window runs from the last allowed request**, not from the first.
- Over the limit: 429 with `X-Retry-After`. The counter update is a conditional write, so parallel requests cannot slip past.
- **It covers only requests to `/api/auth/*`.** Server Functions and `auth.api` are not limited, so the invite page and any daily cap need a limiter of our own.

## 8. Drizzle adapter, CLI, schema and deletion

**Adapter**

- `import { drizzleAdapter } from "better-auth/adapters/drizzle"`, with `provider: "sqlite"` and our `schema`. `transaction` is off by default, as D1 needs.
- `usePlural: true` for plural table exports. The adapter finds tables and columns by their export and property names, so SQL names are free.
- `advanced.database.validateSchema` is on by default: a missing table or column in the Drizzle schema fails requests. It does not query D1.

**CLI**

- The package is now **`auth`**: `npx auth@1.7.32 generate --config <file> --output <file> -y`. `@better-auth/cli` stopped at 1.4.21. [CLI docs][cli]
- It replaces `cloudflare:workers` and `server-only` imports with stubs, so it can load a Worker config.
- `auth create-admin` exists but needs a database it can reach, so it does not fit a D1 binding.

**Generated SQLite schema** (SOURCE: `packages/cli/test/__snapshots__/auth-schema-sqlite.txt`)

- Cascading foreign keys from `session`, `account` and `twoFactor` to `user`. D1 enforces foreign keys by default. [D1 foreign keys][d1-fk]
- Unique `user.email`, `session.token` and `rateLimit.key`. Timestamps are integers in milliseconds.
- **Missing, and worth adding by hand:** a CHECK on `role`, and a unique index on `account (providerId, accountId)`.

**Deletion**

- Order: `user.delete.before` hook, sessions, accounts, user row. Not atomic on D1. `twoFactor` goes by cascade.
- Self-deletion also runs `beforeDelete` first and `afterDelete` last. Admin removal does not.
- **`verification` rows survive.** They have no user column, but 2FA challenges, trusted devices and password resets keep the user id in `value`, for up to 30 days. The purge should delete them by value.
- `rateLimit` rows survive too, holding an IP address and path but no user id.

## 9. Password hashing for the bootstrap

- `import { hashPassword, verifyPassword } from "better-auth/crypto"`. `verifyPassword` takes one object: `{ hash, password }`.
- scrypt with N 16384, r 16, p 1, 64-byte key, after NFKC normalisation. Stored as `<salt hex>:<key hex>` (SOURCE: `@better-auth/utils` 0.5.3, `password`).
- The package picks native `node:crypto` under the `workerd` and `node` conditions, and plain JavaScript otherwise. **UNVERIFIED** which one the OpenNext bundle takes; check the build output.
- The owner needs two rows: `user`, and `account` with `providerId: "credential"`, **`accountId` equal to the user id**, and the hash in `password`.
- Set `emailVerified` on purpose. True allows a GitHub account with that email to link itself (§3), and GitHub sign-in skips 2FA (§4).

## 10. Next.js integration

- `toNextJsHandler(auth)` from `better-auth/next-js` also accepts a handler function, which suits an instance built per request.
- `nextCookies()` must be the **last** plugin. It passes cookies from `auth.api` calls in Server Functions to Next. [Next.js docs][next]
- Server Components cannot set cookies. The plugin skips the refresh for RSC requests but **not for the first document load**, so use `disableRefresh` there.
- `auth.api` calls skip `disabledPaths`, rate limits and, without a `request`, the origin check. Hooks still run. Next's own origin check for Server Actions is separate.

| Package       | Peer range                           | Repo    |
| ------------- | ------------------------------------ | ------- |
| `next`        | `^14 \|\| ^15 \|\| ^16`              | 16.5.3  |
| `react`       | `^18 \|\| ^19`                       | 19.3.1  |
| `drizzle-orm` | `^0.45.2`, or 1.0 from `rc.1`        | 0.45.4  |
| `drizzle-kit` | `>=0.31.4`, or 1.0 from `beta.1`     | 0.31.11 |

## 11. Telemetry and logs

- Telemetry is off by default. Set `telemetry: { enabled: false }` and `BETTER_AUTH_TELEMETRY=0`, because either one can switch it on. [Telemetry docs][telemetry]
- The logger prints `warn` and above to the console. The line that contains an email ("Sign-up attempt for existing email") is `info`, so it is hidden by default.
- **Database errors can leak.** Failed sign-ups, callbacks and session reads log the error object. In `drizzle-orm` 0.45.4 its message includes the query parameters (SOURCE: `errors.js`, `DrizzleQueryError`): emails, session tokens, password hashes or OAuth tokens.
- Pass `logger: { log(level, message, ...args) }` that drops `args` and any message containing `params:`. Give `onAPIError.onError` the same care.
- GitHub access tokens are stored in plain text unless `account.encryptOAuthTokens: true`. The default is false (SOURCE: `packages/core/src/types/init-options.ts`).

## 12. Versions and advisories

**1.7.31 to 1.7.32** ([release][rel], 2026-12-23), the parts that touch us:

- Hook context is `null`, not `undefined`, outside a request.
- `adapter.delete` with an empty `where` no longer deletes rows.
- The CLI loads configs that import `server-only`.
- The TOTP URI uses the plugin's `issuer`.

**Earlier in 1.7.x** ([upgrade guide][upgrade]):

- Forwarded headers are no longer trusted by default.
- The `enable` response for 2FA changed shape, so older examples are wrong.
- A hang on Workers when consuming verification rows was fixed in 1.7.22.

**Advisories worth knowing**, all fixed before 1.7.32:

| Advisory                               | What                                                       | Fixed in |
| -------------------------------------- | ---------------------------------------------------------- | -------- |
| [GHSA-965c-763c-88jm][ghsa-state]      | Critical: OAuth state accepted as a magic link             | 1.7.7    |
| [GHSA-r4xp-prcw-77qf][ghsa-proxy]      | High: OAuth proxy                                          | 1.7.7    |
| [GHSA-9hm7-xhfp-cx58][ghsa-email]      | Unverified provider email treated as verified              | 1.7.16   |
| [GHSA-fvxx-76fc-893x][ghsa-cache]      | Revoked sessions still valid with cookie cache             | 1.7.16   |
| [GHSA-g38m-r43w-p2q7][ghsa-link]       | Pre-registered account linking                             | 1.6.11   |
| [GHSA-xg6x-h9c9-2m83][ghsa-2fa]        | Cookie cache skipped 2FA                                   | 1.4.6    |
| [GHSA-x732-6j76-qmhm][ghsa-paths]      | Repeated slashes bypassed `disabledPaths` and rate limits  | 1.4.5    |

No advisory published by 2026-12-25 lists 1.7.16 or later as affected (GitHub advisories API).

## Still to check on a deployed Preview

- The create hook reads the invite cookie during a real GitHub callback under OpenNext.
- The `Host` header Better Auth sees, and the return from GitHub through Cloudflare Access.
- Native scrypt is in the bundle, and its CPU time.
- A plugin placed before `admin()` hides the banned answer, and the timing is close.

## Sources

- Better Auth docs: [dynamic base URL][dyn], [1.7 upgrade guide][upgrade], [2FA][2fa], [admin][admin], [OAuth proxy][proxy], [sessions][session], [rate limits][rate], [CLI][cli], [Next.js][next], [telemetry][telemetry]
- Better Auth source: [`packages/better-auth/src` at v1.7.32][src], [release 1.7.32][rel]
- GitHub docs: [authorizing OAuth apps][gh-auth], [creating an OAuth app][gh-create]
- Cloudflare docs: [D1 foreign keys][d1-fk]

[src]: https://github.com/better-auth/better-auth/tree/v1.7.32/packages/better-auth/src
[rel]: https://github.com/better-auth/better-auth/releases/tag/v1.7.32
[dyn]: https://www.better-auth.com/docs/guides/dynamic-base-url
[upgrade]: https://www.better-auth.com/docs/guides/1-7-upgrade-guide
[2fa]: https://www.better-auth.com/docs/plugins/2fa
[admin]: https://www.better-auth.com/docs/plugins/admin
[proxy]: https://www.better-auth.com/docs/plugins/oauth-proxy
[session]: https://www.better-auth.com/docs/concepts/session-management
[rate]: https://www.better-auth.com/docs/concepts/rate-limit
[cli]: https://www.better-auth.com/docs/concepts/cli
[next]: https://www.better-auth.com/docs/integrations/next
[telemetry]: https://www.better-auth.com/docs/reference/telemetry
[gh-auth]: https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps
[gh-create]: https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/creating-an-oauth-app
[d1-fk]: https://developers.cloudflare.com/d1/sql-api/foreign-keys/
[ghsa-state]: https://github.com/better-auth/better-auth/security/advisories/GHSA-965c-763c-88jm
[ghsa-proxy]: https://github.com/better-auth/better-auth/security/advisories/GHSA-r4xp-prcw-77qf
[ghsa-email]: https://github.com/better-auth/better-auth/security/advisories/GHSA-9hm7-xhfp-cx58
[ghsa-cache]: https://github.com/better-auth/better-auth/security/advisories/GHSA-fvxx-76fc-893x
[ghsa-link]: https://github.com/better-auth/better-auth/security/advisories/GHSA-g38m-r43w-p2q7
[ghsa-2fa]: https://github.com/better-auth/better-auth/security/advisories/GHSA-xg6x-h9c9-2m83
[ghsa-paths]: https://github.com/better-auth/better-auth/security/advisories/GHSA-x732-6j76-qmhm
