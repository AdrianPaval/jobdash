Type: grilling
Status: resolved
Assignee: claude (session 2026-12-23)
Blocked by:
Map: ../map.md

# Decide roles, capabilities and the invite lifecycle

## Question

[ADR 0006](../../adr/0006-better-auth.md) settles the mechanism: Better Auth's admin plugin (owner = `admin`, guest = `user`) and invite gating through hooks. [ADR 0018](../../adr/0018-core-data-model.md) settles the `invite` and `invite_redemption` tables. What exactly may each role do, and how does an invite work from issue to redemption?

The answer should cover:
- **Capability matrix**, feature by feature, owner vs guest: job search, apply next, CVs, applications, market insights, AI features (do guests get them, and under what per-user cap in ADR 0007's ledger), and every admin surface (unmapped-term review queue, sources and "purge source", company list, provider switch, budgets, invites, user management). Is a third role needed, for example a non-recruiter friend who uses the app for real? Should the owner be able to impersonate a guest (the admin plugin supports it), ban one, or delete one?
- **Where each rule is enforced**: only the rule, not the code layout. ADR 0018 puts a user-scoped data-access layer in front of all user data, and research 01 rules out middleware, so checks sit in layouts and Server Functions. Which checks are page-level and which are data-level?
- **Invite issuance**: owner-only UI; code format and entropy; email-bound vs open; the default for `max_uses`; the **default expiry**; revoking; how the code reaches the invitee (a copyable link with the code prefilled? there is no email service yet); the EN/IT invite page.
- **Redemption**: the email+password path, the GitHub OAuth path (including ADR 0006's Phase 0 fallback of the owner pre-creating guest accounts), failure messages that don't leak which codes exist, and rate limits on code attempts.
- **Owner bootstrap**: how the first admin account is created in each environment (ADR 0010) without an invite.

Output: a new ADR (0021) and new GLOSSARY.md terms. Sandbox contents and guest account lifetime are left to [Decide recruiter sandbox seeding and the guest account lifecycle](18-sandbox-seeding-and-guest-lifecycle.md).

## Answer

Resolved 2026-12-23 by grilling with the owner. The owner accepted every recommendation, in two rounds. Full record: [ADR 0021](../../adr/0021-roles-capabilities-and-invites.md); new terms in [GLOSSARY.md](../../../GLOSSARY.md) (Users and access).

- **Roles:** owner (`admin`), **member** (`member`, a real user: guest capabilities, higher AI caps, exempt from guest lifetime rules) and guest (`user`). Invites grant `user` or `member`, never `admin`; a hook refuses to create any `admin`.
- **Capabilities:** guests and members get every non-admin feature on their own data. A read-only **Data sources** page is open to all. Review queue, sources/purge, company list, provider default, budgets, invites and users are owner-only. No impersonation; the owner can ban, delete, switch user ↔ member and generate reset links, and never sees anyone's content.
- **AI caps** (ledger, before each call; defaults in `app_setting`): guest $0.20/day and $1/30 days, member $1/day and $5/30 days, all guests together $3/month, 10 calls/min per user; same model tier as the owner. The owner sets the default provider; each user may override it for their own calls.
- **Enforcement:** `(app)` and `(admin)` layouts for UX (admin routes 404); the authoritative check is in every Server Function and data-access call, from one static capability map. Destructive owner actions need a fresh session (15 min).
- **Owner security:** required TOTP 2FA, 12 h sessions. Guests/members: optional 2FA, 7-day sliding sessions.
- **Invites:** 100-bit Crockford base32 codes, SHA-256 hashed; open by default, email optional; 1 use (max 10); 7-day default expiry (1/7/30, never "never", so `expires_at` NOT NULL); revocable; link with the code in the URL fragment, or typed; EN/IT chosen at issue.
- **Redemption:** a valid code sets a 30-min invite ticket cookie; account creation claims a use with one conditional UPDATE and releases it on failure; GitHub follows the same path or, per the Phase 0 fallback, the owner pre-creates the account. One generic error for any bad code; 5 checks per IP per 10 min and 20 per day.
- **Self-service:** change password, link/unlink GitHub, export, delete; email can't be changed; lost passwords go through an owner-generated one-time reset link.
- **Owner bootstrap:** `pnpm db:bootstrap-owner --env …`, local hashing + `wrangler d1 execute`, refuses if an admin exists; seed script for local/preview, run once by hand in production.
- **Follow-ups:** amends ADR 0018 (`expires_at` NOT NULL, role CHECK, `member`) and ADR 0007's ledger check. Updated [Decide recruiter sandbox seeding and the guest account lifecycle](18-sandbox-seeding-and-guest-lifecycle.md) and [Decide module boundaries and folder layout](19-module-boundaries.md) with what this decides for them.
