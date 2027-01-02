# 0023. Recruiter sandbox: a seeded demo persona for guests, deleted after 30 days of inactivity

- Status: Accepted (mechanism verified 2026-12-26; extended by [0026](0026-cv-content-schema-cloning-and-active-cv.md): seed contents for `user_pref`, tags, years and levels; `invite.lang`; extended by [0027](0027-ai-feature-catalogue-and-guardrails.md): fictional sample CV files in `core/sandbox`; by [0028](0028-cv-import-pipeline.md): housekeeping also cleans up imports and abandoned AI reservations; seeded applications replaced by [0029](0029-application-tracker.md); guests can edit the demo CV from P1, per [Decide how a CV gets into P1](../planning/issues/34-p1-cv.md); built for P1 on 2026-12-29 in [#15](https://github.com/AdrianPaval/jobdash/issues/15), see "As built")
- Date: 2026-12-23

## Context

PRODUCT.md promises "recruiter self-serve: a sandbox account with seeded demo data, explored alone". [0018](0018-core-data-model.md) makes a sandbox nothing more than a guest's own account. [0021](0021-roles-capabilities-and-invites.md) fixes the roles (guest `user`, `member`, owner `admin`), the guest AI caps, the account-creation hooks (`databaseHooks.user.create.before/after`), 7-day sliding guest sessions, and the rule that the owner never sees inside a guest's account. It exempts members from whatever guest lifetime rule this record sets.

Constraints:

- In production a guest sees the **real, shared job catalog**. Only their own rows (CVs, CV skills, snapshots, imports, applications) can be seeded.
- Jobs open and close daily ([0016](0016-daily-ingestion-sync-design.md)). A job linked to a user's own application stays visible to them after it closes, but a seed applied today needs jobs that are open today.
- Without an active CV, match %, ✓/✗ chips and the meter show nothing ([0020](0020-relevancy-and-market-fit-scoring.md)), so an empty account hides the product's main point.
- D1 has no transactions; `db.batch()` is the only atomic grouping. There is no email service.
- A seed must not spend AI budget. GDPR-minimal: hard deletion, export on demand ([0018](0018-core-data-model.md)), R2 originals purged with the account ([0005](0005-private-r2-for-cv-files.md)).

Decided in [Decide recruiter sandbox seeding and the guest account lifecycle](../planning/issues/18-sandbox-seeding-and-guest-lifecycle.md).

## Decision

### Who is seeded
- **Guests only** (`role = 'user'`), at account creation. Members and the owner start empty.
- Changing a role between guest and member **never adds or removes data**.

### The demo persona
- **One fictional persona**, plainly marked as a demo (e.g. "Alex Rossi (demo)"). Never the owner's real CV, which is private data.
- **Two CVs:** an EN CV for the persona's target role (Software Engineer, see "As built") and an **IT clone** of it (`cloned_from_cv_id` set). The **active CV** is the one in the invite's language. Both CV names carry "(demo)". Per [0026](0026-cv-content-schema-cloning-and-active-cv.md): "the invite's language" is the locale at sign-up (the cookie the invite page sets from `invite.lang`); the seed writes `user_pref` (`active_cv_id`, both scope toggles on); CV skills carry years on most skills (two blank, one deliberately short of typical asks so a ⚠ hint shows), CEFR levels on two spoken languages (Italian native, English C1), and `skillIds` tags on experience entries; the IT clone has `privacyConsent` on.
- About **15 confirmed CV skills**, chosen so the match % varies across jobs and the market-fit gap list has real entries.
- **No AI output** in the seed (no canned suggestions), in any phase.

### Staying valid against a changing catalog
- Skills and the target role are referenced by **slug** (`skill.slug`, `role.slug`) and resolved when the seed is applied. A retired or unknown slug is skipped and logged. A unit test checks every fixture slug against the curated seed lists.
- **Saved jobs are never fixed IDs.** When the seed is applied, one query takes the **top 5 open jobs by match** for the active CV (open to both Remote and Italy, at least 3 skills, `skills_status` not `pending`) and writes them into Apply next, ordered by match (`sort_order`).
- If fewer than 5 qualify (e.g. a fresh environment), the rest are filled with **external applications** from the fixture.
- From P3, the job ranked 6th becomes a sent **application**, plus three external applications at **fictional** companies (applied, interviewing, rejected), each with a CV snapshot. Outcomes are never invented at real companies. Dates and next steps: [0029](0029-application-tracker.md).
- Every date in the seed is **relative to `now`**.
- After seeding, ADR 0016's rule (a user's own closed jobs stay visible) keeps the seeded rows valid.

### The fixture grows by phase
| Phase | Seed contents |
|---|---|
| P1 | Target role, confirmed CV skills, minimal `content`; 5 saved jobs in Apply next |
| P3 | Full CV `content`, the IT clone, applications with snapshots |
| P4 | Nothing added (no AI output) |

- **Guests can edit the demo CV from P1** (2026-12-25), with the same CV form as everyone ([0026](0026-cv-content-schema-cloning-and-active-cv.md)): skills, years, levels, name, language and target role, plus creating and deleting CVs within their cap. Removing a skill and watching match % change is part of the demo. The saved order in Apply next stays until "Re-sort by match"; Reset sandbox restores the persona.
- Each change bumps **`seed_version`**. Existing guests keep what they got; Reset brings the latest version.

### Mechanism
- **One fixture module plus one apply function**, `seedSandbox(userId, { lang, now, ids })`, with the clock and ID generator injected so the result is deterministic.
- It runs in **`databaseHooks.user.create.after`** for `role = 'user'`: the selection query, then **all inserts in one `db.batch()`**.
- If seeding fails, **signup still succeeds**. Verified 2026-12-26: a read plus a `db.batch()` works in `create.after`, but an error that leaves the hook makes sign-up answer 500 although the user exists. So the hook catches it. The error is logged, and the guest sees the normal empty states plus a **"Load demo data"** action. It never deletes: it refuses when the account already has a CV or a saved job (2026-12-29).
- An account the owner pre-creates (0021's GitHub fallback) is seeded the same way.
- **New `user` fields** (Better Auth `additionalFields`, expand migration):
  - `last_active_at`: set at creation, then updated at most once a day from the daily session refresh. It also feeds the owner user list's "last active" column (0021).
  - `sandbox_seed_version` (null = never seeded).
  - `welcome_dismissed_at`, so the welcome note stays dismissed on every device.

### Reset sandbox
- A **"Reset sandbox"** action on the Account page, **guests only**, behind a confirm dialog. Rate-limited to **5 per user per day**.
- It deletes the guest's CVs, CV skills, snapshots, imports (with their R2 objects) and applications, then reseeds with the **latest seed version** and today's jobs.
- It **keeps** auth rows (`user`, `session`, `account`), `invite_redemption` and **`ai_usage`**, so a reset never refills the AI caps.
- Deleting and seeding are **one batch** (changed 2026-12-29, was two), so a reset that fails leaves the account as it was.

### Guest lifetime
- A guest account is **hard-deleted 30 days after `last_active_at`** (in practice after 31, see "As built"). There's no fixed maximum age, since a hiring process can run for months with a recruiter coming back now and then.
- **Members and the owner are exempt.** **Banned guests are not**, so a ban is followed by deletion 30 days after the guest's last activity.
- Invite expiry is unrelated: it gates signup only (0021).
- When the owner switches a member to guest, `last_active_at` is set to now, so nobody is deleted the night of a switch. Seeding doesn't run on a switch. A member turned guest keeps their real data and can use Reset if they want the persona.
- **Where it runs:** a **housekeeping step** at the end of the ingest Worker's daily Cron→Workflow run ([0004](0004-ingest-worker-cron-workflow.md)), isolated from the ingest steps so it can never affect job sync. It deletes at most **50 accounts per run** and logs only a count.
- **One deletion path:** the step calls a shared `purgeUser(userId)` (the `user` row with its `ON DELETE CASCADE`, then its R2 objects; order changed 2026-12-29). Self-delete and owner delete call the same function directly, and Better Auth's own deletion is switched off (0006, 0021; amended 2026-12-28).
- On **preview** there's no cron (0010), so housekeeping runs only when ingest is triggered by hand.
- The **GDPR export** includes seeded rows like any others.

### Warning (in the app; there's no email)
- The **welcome note** and a standing line on the **Account page**: "This sandbox is deleted on 22 Jan 2027 if you don't sign in before then. Export your data any time." (The export sentence joins with the export, [#16](https://github.com/AdrianPaval/jobdash/issues/16).) The date moves forward with each day of activity.
- The owner's **user list** gains a **"deletes on"** column for guests.
- After deletion, signing in gives the usual generic failure.

### First-run guidance
- A **flat, dismissible welcome sheet** at the top of Search, on a guest's first visit, in EN/IT and DESIGN.md's dense, quiet voice. No tour, no motion, no illustration. In three or four lines it says:
  - what this app is;
  - that the jobs are real, from official sources, refreshed daily;
  - that the CV and saved jobs belong to a demo persona the guest can edit or reset;
  - when the sandbox will be deleted.
- It links to the **Data sources** page and the About page's **"How scoring works"**. Once dismissed (`welcome_dismissed_at`), it never returns.

### Demo label (amends DESIGN.md)
- **Production guest:** the scope-line tag reads "Sandbox · demo CV, real jobs" (IT: "Sandbox · CV dimostrativo, annunci reali").
- **Preview:** keeps "Demo data: sample jobs, not real postings".
- **Members and the owner** see no tag in production.

### Reuse
- ADR 0010's **preview seed script** calls `seedSandbox` for its fake guest, and adds only what a sandbox lacks: fake users, the owner bootstrap (0021), fixture postings and jobs.
- **Tests** use the same fixture and function. How is decided in [Decide the testing strategy](../planning/issues/21-testing-strategy.md).

```mermaid
stateDiagram-v2
  direction LR
  [*] --> seeded: invite redeemed (role user), seed in create.after
  [*] --> empty: seeding failed
  empty --> seeded: Load demo data
  seeded --> seeded: Reset sandbox (keeps ai_usage)
  seeded --> deleted: 30 days without activity, or self/owner delete
  empty --> deleted: 30 days without activity, or self/owner delete
  deleted --> [*]
```

### As built for P1 (2026-12-29)
- **Target role: Software Engineer.** Production had 1,535 open jobs that day. Front-end Developer had 16 of them, 4 both remote and open to Italy, so it fails the 30-job minimum. Software Engineer had 254, 73 in scope, at 29 companies.
- **Expiry waits 31 days.** `last_active_at` is written at most once a day, so the last visit can be up to a day newer than it says. The date shown to the guest is still 30 days.
- **Expiry asks twice.** It picks the guests who are due, and each deletion repeats the condition in its own statement. Someone who comes back, or becomes a member, in between is kept. It lives in `core/users`, beside `purgeUser`.
- **Sign-up waits 5 seconds for the seed at most.** A seed that hangs is treated like one that fails.
- **Two more `user` fields**, `sandbox_resets_on` and `sandbox_resets`, count the resets of a UTC day. One that fails counts too.
- **Leaves AI usage unchanged:** there is no `ai_usage` table until [#13](https://github.com/AdrianPaval/jobdash/issues/13). A test compares every table that has a `user_id` before and after a reset, apart from those a reset may change, so it will cover the ledger as soon as the table exists.
- **Left for later:** the R2 files in `purgeUser` and Reset (P4, when CV files exist). `purgeUser` deletes the user row first, because the expiry condition is checked in that statement, so files must go only once the row is gone.

### The full persona (2027-01-02, [#27](https://github.com/AdrianPaval/jobdash/issues/27))
- **Seed version 2:** both CVs in full, each written in its own language. Every place and issuer is made up and says "(demo)".
- **17 skills, as before,** so nobody's match changes. The years equal what the dates of the tagged jobs come to. AWS and Git aren't tagged on any job, or the editor would offer other years for them.
- **The Italian headline is "Software Engineer",** which is what the job is called in Italy, not the role's translated name. So it doesn't follow another role.
- **`seedSandbox`'s `lang`** is the `locale` cookie at sign-up, and the page's language for Reset and "Load demo data".

### The applications (2027-01-02, [#30](https://github.com/AdrianPaval/jobdash/issues/30))
- **Seed version 3:** the four applications of [0029](0029-application-tracker.md), at Rotta Comune, Bottega Vela and Nuvola Bassa, each with "(demo)", and one to the job ranked 6th.
- **Days count from today in Rome.** An interview that would fall on a weekend moves to the Monday after.
- **Notes and next steps** are in `lang`. Job titles are in English in both languages.
- **Each looks as if noted on the day it was sent,** and so does the copy of its CV.
- **The copies** are made in the same batch as the CVs, and are the ones that "Mark as sent" would make. They don't hold the order of demand of the skills, so those print by years and then name.
- The welcome note and the reset texts speak of the applications too, and say that none was really sent.

## Alternatives considered

- **An empty account with good empty states.** Rejected: no active CV means no match %, chips or meter, so the product's main point is invisible to a recruiter exploring alone.
- **Empty account with a "Load demo data" button only.** Rejected as the default: an extra step a recruiter may skip. Kept as the recovery path.
- **Seed lazily on first visit.** Rejected: an extra state to track on every request; `create.after` already runs once per account.
- **The owner's real CV as the persona.** Rejected: private data, and a recruiter could edit a copy of it.
- **Two personas, one per language.** Rejected: twice the fixture to maintain; one persona with an IT clone shows both languages and cloning.
- **Fixed job IDs in the fixture.** Rejected: they close within days and differ between environments.
- **No expiry, or a fixed maximum age.** Rejected: no expiry breaks GDPR-minimal retention; a maximum age deletes recruiters still in a long hiring process.
- **A cron on the web Worker or an owner-only button for deletion.** Rejected: OpenNext doesn't handle scheduled events well, and a manual button gets forgotten.
- **A step-by-step tour.** Rejected: DESIGN.md rules out playfulness and gratuitous motion.
- **Reset that clears `ai_usage`.** Rejected: it would refill the guest AI caps on demand.

## Consequences

- **Extended by [0026](0026-cv-content-schema-cloning-and-active-cv.md):** Reset deletes the CVs (which nulls `user_pref.active_cv_id`), reseeds with the current UI locale and rewrites `active_cv_id`. The 2 seeded CVs count toward the guest cap of 5.

- **Amends [0018](0018-core-data-model.md):** `user` gains `last_active_at`, `sandbox_seed_version`, `welcome_dismissed_at`, `sandbox_resets_on` and `sandbox_resets`.
- **Extends [0021](0021-roles-capabilities-and-invites.md):** `create.after` also seeds guests; the user list gains "deletes on"; a member → guest switch sets `last_active_at`; guests gain a Reset sandbox action.
- **Extends [0016](0016-daily-ingestion-sync-design.md)'s daily Workflow** with an isolated housekeeping step (guest expiry; 0021's invites need no reconcile since 2026-12-28).
- **Amends DESIGN.md:** the demo label's wording depends on the environment (above).
- New EN/IT copy: the welcome note, the Account page's deletion line and Reset dialog, "Load demo data", the label variants.
- **Placement, following [0022](0022-module-boundaries-and-folder-layout.md)'s layout:** a new **`core/sandbox`** feature module (added to 0022's list) holds the persona fixture, `seedSandbox`, and reset, using the injected `clock` and `ids`. Better Auth's `create.after` in `web/src/server/auth` stays thin and calls it. Reset sandbox and "Load demo data" are Server Functions built with `defineAction` and a guest-only capability (`sandbox:reset`), backed by `core.as(actor).sandbox`. Guest expiry and `purgeUser` are `core.system()` operations, called by the ingest Worker's housekeeping step; self-delete and owner delete call `purgeUser` too (2026-12-28). `pnpm db:seed` (root `scripts/`) and tests use the same fixture.
- **Verified 2026-12-26:** `databaseHooks.user.create.after` can run a read query plus a `db.batch()` on D1, but must catch its own errors (see above).
- **Verified 2026-12-29:** an R2 binding can write and delete an object in the preview bucket, and neither bucket has a lock rule. Not tried in production yet.
