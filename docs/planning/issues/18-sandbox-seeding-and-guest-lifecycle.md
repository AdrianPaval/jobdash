Type: grilling
Status: resolved
Assignee: claude (session 2026-12-23)
Blocked by: 17
Map: ../map.md

# Decide recruiter sandbox seeding and the guest account lifecycle

## Question

PRODUCT.md promises "recruiter self-serve: a sandbox account with seeded demo data, explored alone". ADR 0018 says a sandbox is just a guest's own account. What does a new guest find when they first log in, and how long does their account live?

The answer should cover:
- **Seed contents**: an empty account vs a demo persona (an active CV with confirmed skills, a few applications, an ordered "apply next" list) so that match %, ✓/✗ chips and the Applications page show something at once. One persona or one per language (EN/IT)? What does it look like in P1, before the CV builder (P3) and the tracker exist? Seed data must reference real catalog rows (skills, roles, open jobs) that change daily: how does it stay valid?
- **Mechanism**: a versioned fixture in the repo, applied when the invite is redeemed or lazily on first visit, within D1 limits (no transactions, `db.batch()` only). Can the guest **reset** their sandbox to the seed?
- **Guest account lifetime**: does a guest account expire, or get deleted after N days of inactivity? How does that relate to invite expiry, GDPR-minimal retention (PRODUCT.md, ADR 0018's export and deletion), and R2 originals? Is the guest warned first?
- **First-run guidance** for recruiters exploring alone: is there any (a dismissible note, a short tour), and does it fit DESIGN.md's tone?
- **Reuse**: can the same seed feed ADR 0010's preview seed script and the test fixtures? Testing details are left to [Decide the testing strategy](21-testing-strategy.md).

Output: additions to ADR 0021 (or a separate ADR if it grows), plus GLOSSARY.md terms. Depends on the capability matrix from [Decide roles, capabilities and the invite lifecycle](17-roles-and-invites.md), now resolved in [ADR 0021](../../adr/0021-roles-capabilities-and-invites.md).

### Settled by ADR 0021 (take as given)
- Three roles: guest (`user`), **member** (`member`) and owner. Guests and members have every non-admin feature on their own data. **Members are exempt from whatever guest lifetime rules this ticket decides**, so the lifetime rules apply to `role = 'user'` only. The owner can switch a user between guest and member.
- Invites expire after 7 days by default (1/7/30, never unlimited) and are single-use by default; invite expiry gates **signup only**, not the account's lifetime.
- Guests have AI within caps ($0.20/day, $1/30 days, $3/month shared guest pool). A seed must not spend AI budget.
- An account is created through `databaseHooks.user.create.before/after` (the invite claim and redemption happen there); `create.after` is the natural hook for seeding on redemption, if that's the choice.
- Sessions: 7-day sliding for guests. The owner can ban or delete a guest (delete reuses the self-delete path, purging R2), and cannot see inside their account (no impersonation).
- A read-only Data sources page is open to every signed-in user; first-run guidance may point there.
- Output: additions to ADR 0021 or, if it grows, a separate ADR.

### Settled by ADR 0022 (take as given)
[Decide module boundaries and folder layout](19-module-boundaries.md) fixed where this ticket's mechanism lives ([ADR 0022](../../adr/0022-module-boundaries-and-folder-layout.md)):
- Seeding and reset logic and their queries belong in `packages/core` (a `core/sandbox` feature module, or inside `cv`/`applications`), not in `web`. If seeding runs on redemption, Better Auth's `create.after` hook in `web/src/server/auth` stays thin and calls it.
- A guest-initiated reset is a Server Function built with `defineAction` and a capability; a scheduled lifetime sweep (if any) runs through `core.system()` from the ingest Worker's cron or Workflow.
- Writes use the injected `clock` and `ids`, so one versioned seed fixture produces deterministic rows for tests, `pnpm db:seed` (root `scripts/`) and preview. Taxonomy seed data lives in `packages/db/seed/`.

## Answer

Resolved 2026-12-23 by grilling with the owner, who accepted every recommendation in two rounds. Full record: [ADR 0023](../../adr/0023-recruiter-sandbox-and-guest-lifetime.md) (0022 was taken by the module boundaries ADR in a parallel session). Pointers added to ADR 0021 and ADR 0018. DESIGN.md's demo label and a new welcome-note entry are amended. New terms are in [GLOSSARY.md](../../../GLOSSARY.md) under Users and access.

- **Seed:** guests only (`role = 'user'`) get a fictional **demo persona**: an EN CV for the target role (likely Frontend Developer) plus an IT clone, the active one in the invite's language, about 15 confirmed skills by slug, and the **top 5 open jobs by match** picked at seed time into Apply next (external applications fill any shortfall). Applications with snapshots arrive in P3. No AI output, ever. Dates are relative to `now`. Members and the owner start empty, and role switches never touch data.
- **Mechanism:** one versioned fixture plus `seedSandbox(userId, { lang, now, ids })`, run in `create.after` as one `db.batch()`. A failure doesn't block signup and leaves a "Load demo data" action. New `user` fields: `last_active_at`, `sandbox_seed_version`, `welcome_dismissed_at`. `seed_version` grows by phase. Existing guests aren't migrated.
- **Reset sandbox:** guests only, 5 per day. It deletes their CVs, imports (with R2) and applications, then reseeds with the latest version. It keeps auth rows, `invite_redemption` and `ai_usage`, so the AI caps aren't refilled.
- **Lifetime:** a guest is hard-deleted **30 days after `last_active_at`**, with no fixed maximum age. Members and the owner are exempt; banned guests are not. A member → guest switch sets `last_active_at` to now. The deletion runs as an isolated **housekeeping step** in the daily ingest run (at most 50 per run) through one shared `purgeUser` (also used by self-delete and owner delete). Invite expiry is unrelated.
- **Warning (in the app; there's no email):** the welcome note, a standing line on the Account page with the deletion date, and a "deletes on" column in the owner's user list.
- **First-run guidance:** a flat, dismissible welcome sheet on Search. No tour.
- **Demo label:** production guests see "Sandbox · demo CV, real jobs" / "Sandbox · CV dimostrativo, annunci reali"; preview keeps "Demo data: sample jobs, not real postings".
- **Reuse:** the preview seed script and tests call the same `seedSandbox`. Test details are left to [Decide the testing strategy](21-testing-strategy.md).
- **Follow-ups:** Phase 0 checks added to the map (seeding in `create.after` on D1; the ingest Worker's R2 binding for purges). [Decide module boundaries and folder layout](19-module-boundaries.md) was already resolved; ADR 0023 follows its notes above (`core/sandbox`, a thin `create.after`, reset through `defineAction`, expiry through `core.system()`). Added a "Settled by ADR 0023" section to [Decide the testing strategy](21-testing-strategy.md), which is now unblocked.
