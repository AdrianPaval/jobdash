# 0021. Roles, capabilities and the invite lifecycle: three roles, a data-level capability check, single-use expiring invites

- Status: Accepted (verified and amended 2026-12-26, see Verified below; extended by [0026](0026-cv-content-schema-cloning-and-active-cv.md): CV and import caps, `invite.lang`, the provider override's home in `user_pref`; extended by [0027](0027-ai-feature-catalogue-and-guardrails.md): `ai_default_provider`, the override's UI, the cap and failure copy; members can be invited from P1, per [Decide how a CV gets into P1](../planning/issues/34-p1-cv.md))
- Date: 2026-12-23

## Context

[0006](0006-better-auth.md) fixes the mechanism: Better Auth's admin plugin for roles, invite gating through hooks, account deletion with a purge hook. [0018](0018-core-data-model.md) fixes the `invite` and `invite_redemption` tables and puts a user-scoped data-access layer in front of all user data. [0007](0007-ai-sdk-gateway-byok-spend-cap.md) fixes the `ai_usage` ledger as the only spend check made before a call. [0010](0010-environments.md) fixes three environments, with preview behind Cloudflare Access. Research 01 rules out middleware, so authorization sits in layouts and Server Functions.

Constraints that shape this record:

- There is **no email service**: no verification mails, no reset mails, no invite mails.
- D1 has **no transactions**; `db.batch()` is the only atomic grouping.
- The app is a portfolio piece judged on security, and recruiters explore it alone in their own accounts. They must never see the owner's private data, and the owner should not see theirs.

Decided in [Decide roles, capabilities and the invite lifecycle](../planning/issues/17-roles-and-invites.md). Sandbox contents and guest account lifetime are decided in [0023](0023-recruiter-sandbox-and-guest-lifetime.md) ([Decide recruiter sandbox seeding and the guest account lifecycle](../planning/issues/18-sandbox-seeding-and-guest-lifecycle.md)).

## Decision

### Roles

| Role | Who | `user.role` | Created by |
|---|---|---|---|
| **Owner** | The portfolio author; exactly one. | `admin` | The bootstrap script only |
| **Member** | Someone who uses the app for real (e.g. a friend job-hunting). | `member` | An invite with role `member` |
| **Guest** | A recruiter or interviewer exploring their sandbox. | `user` (default) | An invite with role `user` |

- `member` is a custom role through the admin plugin's `createAccessControl`. It has the same capabilities as a guest. It differs only in its AI caps and in being exempt from the guest lifetime rule in [0023](0023-recruiter-sandbox-and-guest-lifetime.md) (guests are deleted 30 days after their last activity).
- `invite.role` is `CHECK (role IN ('user','member'))`. **No invite can grant `admin`.**
- `databaseHooks.user.create.before` rejects any creation that would produce an `admin`. The owner can come into existence only through the bootstrap script (below).

### Capability matrix

The owner sees their own data only, like everyone else. Nobody reads another user's rows.

| Feature | Guest | Member | Owner |
|---|---|---|---|
| Job search, filters, detail panel | ✓ | ✓ | ✓ |
| Apply next, applications, saved jobs (own) | ✓ | ✓ | ✓ |
| CVs: create, clone, import, export (own), within per-role caps ([0026](0026-cv-content-schema-cloning-and-active-cv.md): guest 5 CVs / 3 imports, member 20 / 20, owner 50 / 50, in `app_setting`) | ✓ | ✓ | ✓ |
| Market insights | ✓ | ✓ | ✓ |
| AI features (own data) | ✓ within caps | ✓ within caps | ✓ within the global cap |
| Personal AI provider override | ✓ | ✓ | ✓ |
| **Data sources** page (read-only: sources, attribution, last run status and counts) | ✓ | ✓ | ✓ |
| Account: change password, export data, 2FA | ✓ (2FA optional) | ✓ (2FA optional) | ✓ (2FA required) |
| Account: link/unlink GitHub, delete account (2026-12-30) | ✓ | ✓ | |
| Unmapped-term review queue | | | ✓ |
| Sources: enable/disable, purge source | | | ✓ |
| Company list | | | ✓ |
| Default AI provider, budgets and caps | | | ✓ |
| Invites: issue, list, revoke | | | ✓ |
| Users: list, ban/unban, delete, change role (user ↔ member), generate reset link | | | ✓ |

- **No impersonation.** The admin plugin's impersonation endpoints are disabled, and so are all its other HTTP endpoints: three of them can create an owner, and none checks the second factor. (2026-12-28: owner pages don't call them either. `core.as(actor).admin` does the work, so the capability check, the isolation tests and one atomic `batch()` cover it.) The owner never sees inside a guest's CVs, applications or AI output.
- The **user list** shows email, role, created, last active, AI spend (day / 30 days), and the invite used. It shows no content.
- **Ban** revokes all the user's sessions at once. **Delete** calls `purgeUser`, the one deletion path (2026-12-28).
- The list leaves the owner out: nothing on it applies to them (2026-12-28).

### AI caps

The `ai_usage` ledger checks every limit **before** a call, as a reservation (0007):

| Limit | Guest | Member | Owner |
|---|---|---|---|
| Per user, per UTC day | $0.20 | $1.00 | none beyond the global cap |
| Per user, rolling 30 days | $1.00 | $5.00 | none beyond the global cap |
| **Guest pool**: all guests together, per calendar month | $3.00 | n/a | n/a |
| Rate limit (Workers Rate Limiting binding) | 10 calls/min | 10 calls/min | 10 calls/min |

- The values are defaults, editable by the owner at `/admin/ai` and then stored in `app_setting` (2027-01-02, [#13](https://github.com/AdrianPaval/jobdash/issues/13)). The page also has the switch for all AI. The limits on CVs per role stay in code.
- The global caps of 0007 still sit above all of them.
- Guests use the **same model tier** as the owner, so the demo shows real quality. (Preview stays forced to the cheap tier, per 0010.)
- When a cap is hit, the user sees a calm EN/IT message ("Demo AI limit reached for today.") and no call is made.

### Provider switch

- The owner sets the **default provider** (`app_setting`).
- Every user may set a **personal override** for their own AI calls, under their own caps, so a recruiter can try the switch. It is stored per user, as `user_pref.ai_provider_override` ([0026](0026-cv-content-schema-cloning-and-active-cv.md)); the column lands with the AI-features design.
- System tasks (skill extraction, batch jobs) always follow the owner's default.

### Where rules are enforced

- **Page level (UX only).** One layout per route group: `(app)` requires a session; `(admin)` requires `admin` **with a passed 2FA**. A failed check redirects to sign-in. Admin routes answer **404, not 403**, to anyone else, signed-out visitors included, because a redirect would show that the address exists. Only an owner who still has to set up 2FA is redirected (2026-12-27). Next builds a page, its title and its layout side by side, so each of the three checks: the layout alone would let the text or the title travel along with the 404. The 404 hides the page's content, not that the address exists: status, title and visible text are the same as for a missing address, but the raw HTML names the `(admin)` route group, and a request with an `RSC` header gets a redirect where a missing address gets a 404. Only middleware could even that out, and the repo is public, so we accept it. Layouts don't run on Server Function calls, so this layer never protects a mutation.
- **Data level (authoritative).** Every Server Function and every data-access-layer entry point checks the session again, then the capability, from **one static map in code** (role → capabilities, built with `createAccessControl`), e.g. `can(session, "invite:create")`. A banned, deleted or expired session fails here. User-owned queries are always scoped to the session's user ID (0018).
- **Fresh session** (signed in within the last 15 minutes) is additionally required for destructive owner actions: purge source, delete user, change budgets and caps, and create a reset link, which opens someone's account (2026-12-28). Users need one too, for what ends their own account or changes its ways in: deleting it, linking or unlinking GitHub, and adding a first password (2026-12-30).

### Sessions and owner security

- **Owner:** TOTP 2FA (Better Auth `twoFactor` plugin, with backup codes) is **required**. Enrolment is forced at first sign-in. Sessions last **12 hours**, and activity doesn't extend them.
  - The owner signs in with password and code only. **GitHub sign-in is refused**, because Better Auth doesn't ask for the code after it.
  - Each session records whether its sign-in passed the second factor (`session.two_factor_passed`). Better Auth only records that 2FA is set up.
  - Until a session has passed the code, the owner can use it only to set up 2FA or sign out. This also covers Better Auth's own endpoints, which would otherwise accept the password alone.
  - Trusted devices, which skip the code for 30 days, are refused for everyone. The owner can't turn 2FA off.
- **Guests and members:** 2FA optional. Sessions last **7 days**, sliding, refreshed daily. Pages can't renew a cookie, so the app shell calls `/api/auth/get-session` from the browser for sessions to slide, when a page opens and when its tab comes back (2026-12-28). Reading the session also writes `last_active_at`, at most once a day.

### Invite issuance (owner only)

- **Code:** 20 characters of Crockford base32 (100 bits, no ambiguous characters), displayed as `XXXXX-XXXXX-XXXXX-XXXXX`. Input is normalized (case, dashes, I/L→1, O→0). Stored as **SHA-256** in `code_hash`; with this entropy a slow hash isn't needed. Shown once, at issue.
- **Open by default.** `email` is optional. With no email service, nobody proves address ownership on the password path, so the real protection is the secret code, a single use and a short expiry. If set, `email` must match the typed email, or GitHub's verified primary email.
- **Uses:** `max_uses` defaults to **1**, at most **10** (a panel of interviewers).
- **Expiry:** defaults to **7 days**; the choices are 1, 7 or 30 days. There is no "never": `expires_at` becomes **NOT NULL** (amends 0018).
- **Language:** the owner picks EN or IT for the invite page, stored as `invite.lang` (NOT NULL, default `en`, [0026](0026-cv-content-schema-cloning-and-active-cv.md)). The sandbox seed's active CV follows the locale at sign-up, which this sets.
- **Revoke** sets `revoked_at`. It blocks future redemptions and leaves accounts already created alone; banning handles those.
- The invite list shows each invite's status, derived: **active**, **used up**, **expired** or **revoked**.

### Delivery

- The owner copies a link: `https://<domain>/invite#<code>`. The code sits in the **URL fragment**, so it never reaches the server, logs or `Referer`. Client JS reads it and POSTs it.
- The invite page also accepts a **typed code**, for codes read out on a call.
- The page opens in the invite's language (sets the locale cookie, 0008) and has the usual EN/IT switch. (2026-12-28: only a valid code tells which language that is. While the code is checked, and when it's refused, the page is in the browser's language.)
- The page takes the code out of the address bar as soon as it has read it (2026-12-28).
- A signed-in user opening an invite link sees "You're already signed in."
- `/sign-up` without an invite ticket redirects to the invite page.

### Redemption

1. **Check the code.** The invite page POSTs the code. If valid, the server sets a signed, httpOnly, `SameSite=Lax` **invite ticket** cookie (invite ID, 30-minute life) and shows sign-up: email + password, or "Continue with GitHub".
2. **Claim a use.** In `databaseHooks.user.create.before`, read the ticket, choose the new user's ID and claim one use with a single conditional statement: `INSERT INTO invite_redemption … SELECT … WHERE` the invite is open and has fewer uses than `max_uses`. Zero rows changed means the invite was used up or expired in the meantime: refuse.
3. **Settle it.** After every request to Better Auth that made a claim, however it ended: a user without a way to sign in is removed, and a claim without a user is **released** (deleted). D1 has no transactions, and no hook hears about every failure. A claim that a crash leaves behind stops counting after **10 minutes**, and a user it left without a way to sign in is removed at the next code check, so nothing has to run periodically. A use counts when its user exists, when its user has been deleted, or during those 10 minutes.
   - **Changed 2026-12-28.** The plan was a `used_count`, corrected from the redemptions, which would go with their user. Deleting a user would then have made a used code valid again.
4. **GitHub path:** the same flow, if Phase 0 confirms the hook can read the cookie during OAuth signup (0006). **Fallback:** the owner pre-creates the account by email from the user list, and GitHub sign-in links to it by verified email (`disableImplicitSignUp` stays on). (2026-12-26: the hook can read it, so the fallback isn't used. It would also need the account created with `email_verified` on.)
5. **Failure messages:** one generic message for unknown, expired, revoked and used-up codes alike: "This invite isn't valid. It may have expired or already been used. Ask for a new one." Once the code is proven valid, specific messages are fine (e.g. email mismatch, weak password).
6. **Rate limits** on code checks: **5 per IP per 10 minutes, 20 per IP per day**, keyed on `cf-connecting-ip`. (2026-12-26: Better Auth applies one rule per path and none to Server Functions, so issue 1.10 needs a limiter of its own for these two. 2026-12-28: it's the table `invite_check`, and only **wrong** codes count, so that ten interviewers can join from one office. The windows are fixed: they start on the clock, so someone may use up two of them in a row. Every check is counted until its answer is known, so more than five right codes from one address in the same instant can still be told to wait.)
7. **Banned users** signing in get the same generic message as any failed sign-in.

### Account self-service

- Every user can change their password (current password required) and export their data (0018). Everyone but the owner can also link or unlink GitHub (at least one sign-in method must remain) and delete their account (0006).
- **As built** (2026-12-30, [#16](https://github.com/AdrianPaval/jobdash/issues/16)):
  - Changing the password ends every other session. Better Auth's own way of doing that also replaces the current one, which would sign the owner out for lack of a code, so we end the others ourselves.
  - Whoever joined with GitHub can add a password. As there is no old one to ask for, it needs a sign-in from the last 15 minutes. So do linking and unlinking GitHub, and deleting the account.
  - Only a GitHub account with this account's email, verified, can be linked, and only from the Account page: signing in never links one, or an unlinked account would come back. The owner can't link one.
  - Unlinking is one statement in core that also checks for a password. Better Auth reads first and deletes later, so two requests at once could remove both ways in.
  - 2FA needs a password, and GitHub sign-in doesn't ask for the code. The page says so.
  - Deleting asks for the account's email. The owner can't delete their own account: nobody could run the app after that.
- **Email can't be changed**, by the user or the owner: a new address can't be verified, and email-bound invites and GitHub linking rely on it. The workaround is a new invite.
- **Lost password:** there's no self-serve reset. The owner generates a **one-time reset link** (Better Auth verification token, 1-hour expiry) from the user list and passes it on like an invite: `/reset-password#<token>`. A newer link replaces an older one, and a new password ends every session (2026-12-28). The owner never sets or sees the password.

### Owner bootstrap

- `pnpm db:bootstrap-owner --env <local|preview|prod>` prompts for email and password, hashes the password locally with Better Auth's own scrypt function, and inserts the `admin` user and its credential account through `wrangler d1 execute`.
- It **refuses if an admin already exists**. A unique index also allows only one `admin` row.
- The account is created with `email_verified` off, so a GitHub account with the same email can't link itself to it.
- **Local and preview:** the seed script calls it with fixed fake credentials (preview stays behind Cloudflare Access anyway).
- **Production:** run once, by hand. 2FA enrolment is forced at first sign-in.
- There is no bootstrap endpoint and no "first user becomes admin".

```mermaid
stateDiagram-v2
  direction LR
  [*] --> active: owner issues (code shown once)
  active --> used_up: uses = max_uses
  active --> expired: now > expires_at
  active --> revoked: owner revokes
  used_up --> [*]
  expired --> [*]
  revoked --> [*]
```

## Alternatives considered

- **Two roles only, with per-user overrides for a friend.** Rejected: `invite.role` already exists, so a third role costs one CHECK value and one map entry, and it stops guest lifetime rules from deleting a real user.
- **Impersonation for support.** Rejected: it would let the owner read a recruiter's CVs and applications; a privacy-first story is worth more than the convenience.
- **Read-only "viewer" guests.** Rejected: the sandbox exists to show the real product working.
- **Email-bound invites by default.** Rejected: without verification mails the binding proves nothing on the password path, and it adds friction when the address isn't known.
- **No invite expiry.** Rejected: a leaked link would stay valid forever.
- **Code in the query string.** Rejected: it lands in logs and `Referer` headers.
- **Bootstrap endpoint with a one-time secret, or first user becomes admin.** Rejected: a standing attack surface, or a race.
- **Owner sets a guest's password.** Rejected: the owner would know it.

## Consequences

- **Amends [0018](0018-core-data-model.md):** `invite.expires_at` becomes NOT NULL; `invite.role` gains a CHECK of `user | member`; `user.role` can be `member`. Better Auth's `twoFactor` plugin adds its own generated table.
- **Amends [0007](0007-ai-sdk-gateway-byok-spend-cap.md)'s ledger check:** per-role daily and 30-day caps, plus the monthly guest pool (sum of guests' `ai_usage`), are checked before each call. The `(user_id, created_at)` index already serves them.
- **Extended by [0023](0023-recruiter-sandbox-and-guest-lifetime.md):** `create.after` also seeds a guest's demo persona; the user list gains a "deletes on" column for guests; switching a member to guest sets `last_active_at` to now; guests get a Reset sandbox action.
- The capability map is one module; the module boundaries design ([Decide module boundaries and folder layout](../planning/issues/19-module-boundaries.md)) places it and the data-access layer that applies it.
- The user list, invite list and reset-link flow are owner admin pages that need EN/IT copy and DESIGN.md styling; the invite and sign-up pages are public pages that need the same.

## Verified (2026-12-26)

Details in [0006](0006-better-auth.md).

- **The hook reads the invite ticket cookie during GitHub sign-up: yes,** on a deployed Preview with a real GitHub account.
- **`twoFactor` and the `member` role work with the Drizzle adapter on D1: yes.**
- **The bootstrap script's hash verifies in the deployed Worker: yes.**
- **Banned users** get the same status and message as a wrong password. Better Auth answers 403 by default, so our own session rule runs before the admin plugin's.
- **Built 2026-12-28** ([#14](https://github.com/AdrianPaval/jobdash/issues/14)), before AI extraction ([#13](https://github.com/AdrianPaval/jobdash/issues/13)). So the user list has no AI spend yet, and caps can't be changed. The page that turns 2FA on or off comes with the Account page ([#16](https://github.com/AdrianPaval/jobdash/issues/16)); until then linking and unlinking GitHub stay closed too. The page itself opened to everyone on 2026-12-29: it says who is signed in, and leads the owner to the invites.
- **Refusing a sign-up** needs a check in `hooks.before` as well as in `user.create.before`. Otherwise an email that has an account gets a different answer.
