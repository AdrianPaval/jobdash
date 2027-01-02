# 0026. CVs: a plain-text, versioned content schema, skills only in `cv_skill`, full-copy clones, and the active CV in `user_pref`

- Status: Accepted, pending verification in later build tickets (extended by [0027](0027-ai-feature-catalogue-and-guardrails.md): `user_pref.ai_provider_override` and `ai_notice_seen_at`, `ai_result` cascade, AI suggestions in the export, import redaction placeholders; import amended by [0028](0028-cv-import-pipeline.md): originals deleted with their draft or CV, `other` language, text limit; proposed CV, changing the CV sent and `cv.tailored_for_job_id` decided in [0029](0029-application-tracker.md); amended 2026-12-25 by [Decide how a CV gets into P1](../planning/issues/34-p1-cv.md): a CV form ships in P1, the headline follows the role until edited, settings and skills are editable on phone; 2026-12-25: the market-fit card ships in P2)
- Date: 2026-12-23

## Context

[0018](0018-core-data-model.md) left the CV as a skeleton. It gave `cv.content` as "one Zod-validated document: profile, experience, education, projects…", with `cv_skill` as the single home of a CV's skills, `cv_snapshot` taken when an application is sent, `cv_import` for uploaded originals, and no edit history. Since then, more decisions have come to depend on the CV:
- [0017](0017-skill-extraction-and-normalization.md): CV skills are chosen explicitly. The AI only proposes, and the user confirms.
- [0020](0020-relevancy-and-market-fit-scoring.md): the job match reads the **active CV**'s skills, years are only a ⚠ hint, and market-fit needs a target role.
- [0021](0021-roles-capabilities-and-invites.md): three roles, and caps stored in `app_setting`.
- [0022](0022-module-boundaries-and-folder-layout.md): `core/cv`, `core/scoring` and `core/insights` are separate modules, every input is checked with Zod, and `CvContent` is published through `@jobdash/core/schemas` for forms and PDF templates.
- [0023](0023-recruiter-sandbox-and-guest-lifetime.md): the demo persona has an EN CV plus an IT clone, and the active CV is the one in the invite's language.
- [0025](0025-market-insights-catalogue-and-aggregation.md): the insights page defaults to the active CV's target role and to Search's Remote/Italy toggles, "one shared per-user setting" with no home yet.

D1 constraints apply ([0003](0003-d1-and-drizzle.md)): no transactions, at most 100 bound parameters per statement, and `db.batch()` as the only atomic grouping. Research 04 §2 says AI output schemas must be flat and use nullable fields, never optional ones. Research 04 §7–8 sets CV import (native PDF input, or `unpdf`/`mammoth`) and client-side `@react-pdf/renderer` export ([0005](0005-private-r2-for-cv-files.md)).

Decided in [Decide the CV content schema, cloning and the active CV](../planning/issues/26-cv-content-schema-and-active-cv.md).

## Decision

### Content: sections and text
- **Fixed, typed sections:** `basics`, `summary`, `experience[]`, `education[]`, `projects[]`, `certifications[]`, plus a `privacyConsent` flag. There are no custom or free-form sections in v1. New sections come later as a schema-version bump.
- **Skills and spoken languages are not in `content`.** Both live only in `cv_skill`. Spoken languages are skills of category `spoken_language`, so a CV listing "Italian" matches postings that require Italian. Templates print them as a separate "Languages" block.
- **Plain text only.** Strings may contain line breaks, and nothing else is interpreted: no Markdown, no HTML. Bullets are their own field, `highlights: string[]`. Links appear only in URL fields (`https://`/`http://`; `mailto:` only for email). Nothing needs sanitising, the PDF templates map fields straight to nodes, and the AI output stays a simple JSON shape.
- **Dates** are strings in the form `YYYY-MM` or `YYYY`. `start` is required on experience, education and project entries. `end: null` means "present" ("in corso"). A certification has an optional `issued` date.
  - Zod checks that `end` is not before `start` (compared at the precision both share), and that `start` is not in the future (education may carry an expected future end). The second check belongs to the editor that writes dates (P3), not to `CvContent`: it depends on today, and the P1 form writes no dates (2026-12-28).
  - Dates are formatted with `Intl.DateTimeFormat` in the **CV's** language.
- **Order** is the user's. The editor offers a one-click "Sort by date", newest first, and never re-sorts on its own.
- **Every list entry has a stable `id`** (a short random string, generated client-side). It keeps reordering stable and lets later AI suggestions point at an entry.
- **No photo, date of birth, nationality or marital status.** They mean extra personal data, bias in international hiring, and R2 image handling.
- **`privacyConsent: boolean`** prints the Italian data-processing authorisation as a fixed, versioned sentence. It is stored in the template's i18n messages, in the CV's language, and is not editable. It defaults to `true` on IT CVs and `false` on EN CVs when the CV is created, and stays a visible toggle. A clone keeps the flag it had.

### Saving, completeness and limits
- **Saving is lenient.** Every text field in `content` may be empty, so a new or half-typed CV always saves. The editor **autosaves** (after 700ms of quiet, with a retry state and a leave-page guard), so there is no Save button ([Prototype the CV builder](../planning/issues/27-prototype-cv-builder.md)). Strings are trimmed, and an empty string is stored as `null`. Only the row needs `cv.name` and `cv.language`.
- **Completeness is a warning, never a block.** The pure function `cvCompleteness(content)` lists warnings: no full name, no email or phone, an entry missing its role, organisation or start date. They are shown next to the fields and once per CV at the top of the PDF proof sheet before the first download ("Fix it" or "Export anyway"). The "already asked" flag lives in the browser (`localStorage`, keyed by CV id), not in a column: asking again on another device is acceptable.
- **Hard limits, enforced by Zod:**

  | Field | Limit |
  |---|---|
  | `cv.name` | 80 characters |
  | full name / headline / location | 100 / 120 / 100 characters |
  | links | at most 6 (label 40, URL 500 characters) |
  | summary | 1,200 characters |
  | entries: experience / education / projects / certifications | at most 20 / 10 / 15 / 20 |
  | role, organisation, institution, qualification, project or certification name, issuer | 120 characters |
  | description / notes | 1,500 characters |
  | highlights | at most 8 per entry, 300 characters each |
  | `skillIds` per entry | at most 15 |
  | `cv_skill` rows per CV | at most 80 (keeps ADR 0020's `json_each` array small) |
  | serialised `content` | 64 KB |

  Every field at its limit comes to more than 64 KB. A save that would pass it is refused whole, with its own message (2026-12-31, [#25](https://github.com/AdrianPaval/jobdash/issues/25)).

### One language per CV
- `cv.language` (en | it) is the language of the user's text. Content is not tagged per field.
- The CV's language drives everything printed or formatted for the CV: PDF headings, "present", date formats, hyphenation (research 04 §8), the privacy sentence, and **skill labels** (`label_en`/`label_it`). The UI locale ([0008](0008-cookie-based-next-intl.md)) drives only the editor's chrome.
- `language` can be changed after creation (an import may guess wrong), with the note "This changes headings and skill names only, not your text."

### The schema as the single source, versioned by upgrading on read
- **`CvContent`** in `core/cv/schemas.ts`, published through `@jobdash/core/schemas`, is the only definition. These all use it: the editor forms, the `defineAction` inputs, the PDF templates, the import mapper and the GDPR export (as a generated JSON Schema). The type is `z.infer<typeof CvContent>`.
- **`content_schema_version`** is an integer starting at 1. `core/cv` keeps a chain of pure upgraders (`v1 → v2 → …`), each unit-tested on fixtures.
  - Every read upgrades and then validates, through `parseCvContent(raw, version)`. Every write stores the latest version.
  - **Snapshots are upgraded on read and never rewritten**, so upgraders are kept forever.
  - Adding optional fields needs no bump. Renaming, restructuring or tightening a limit needs a bump and an upgrader, which trims or flags so that reads never fail.
  - A document that still fails validation opens in a read-only "needs repair" state showing its saved data, and the failure is logged. It is never dropped. The CV builder prototype settled how it looks: the saved fields as a readable list by section, the failing field outlined with the Zod issue's reason, plus Copy all text, Download data (JSON) and Delete. Export and Duplicate are off. Its `cv_skill` rows still count for matching, so `parseCvContent` must return the raw document and the issue path, not just fail.
- There is no batch rewrite migration. An optional system script "rewrite all to latest" may exist for housekeeping, but nothing depends on it.

### Zod sketch

```ts
// core/cv/schemas.ts (published via @jobdash/core/schemas)
export const CV_CONTENT_VERSION = 1;

const text = (max: number) =>
  z.string().trim().max(max).transform((s) => (s === "" ? null : s)).nullable();
const url = z.string().trim().max(500).url().refine((u) => /^https?:\/\//.test(u)).nullable();
const yearMonth = z.string().regex(/^\d{4}(-(0[1-9]|1[0-2]))?$/);      // "2023-04" | "2019"
const entryId = z.string().min(6).max(16);
const skillIds = z.array(z.number().int().positive()).max(15).default([]);

const dated = <T extends z.ZodRawShape>(shape: T) =>
  z.object({ id: entryId, start: yearMonth.nullable(), end: yearMonth.nullable(), ...shape })
    .superRefine(endNotBeforeStart);                                     // compared at shared precision

export const CvContent = z.object({
  basics: z.object({
    fullName: text(100),
    headline: text(120),
    email: z.string().trim().max(254).email().nullable(),
    phone: text(40),
    location: z.object({ city: text(100), country: z.string().length(2).nullable() }), // ISO alpha-2
    links: z.array(z.object({ id: entryId, label: text(40), url })).max(6),
  }),
  summary: text(1200),
  experience: z.array(dated({
    role: text(120), organisation: text(120), location: text(100),
    description: text(1500), highlights: z.array(z.string().trim().min(1).max(300)).max(8),
    skillIds,
  })).max(20),
  education: z.array(dated({
    qualification: text(120), institution: text(120), notes: text(1500),
  })).max(10),
  projects: z.array(dated({
    name: text(120), role: text(120), url,
    description: text(1500), highlights: z.array(z.string().trim().min(1).max(300)).max(8),
    skillIds,
  })).max(15),
  certifications: z.array(z.object({
    id: entryId, name: text(120), issuer: text(120), issued: yearMonth.nullable(), url,
  })).max(20),
  privacyConsent: z.boolean(),
}).superRefine(maxSerializedBytes(64 * 1024));

export type CvContent = z.infer<typeof CvContent>;

// `start` is nullable in the stored shape (lenient save); cvCompleteness() warns when it is missing.

export const CvSkillInput = z.object({
  skillId: z.number().int().positive(),
  years: z.number().int().min(0).max(40).nullable(),                  // 0 = under a year
  level: z.enum(["A1", "A2", "B1", "B2", "C1", "C2", "native"]).nullable(), // spoken_language only
});

// The AI's import target: flat, nullable, no refinements (research 04 §2).
export const CvImportDraft = z.object({
  detectedLanguage: z.enum(["en", "it", "other"]),                    // "other": ADR 0028
  basics: z.object({ fullName: z.string().nullable(), headline: z.string().nullable(),
    email: z.string().nullable(), phone: z.string().nullable(),
    city: z.string().nullable(), country: z.string().nullable(),
    links: z.array(z.object({ label: z.string().nullable(), url: z.string() })) }),
  summary: z.string().nullable(),
  experience: z.array(z.object({ role: z.string().nullable(), organisation: z.string().nullable(),
    location: z.string().nullable(), start: z.string().nullable(), end: z.string().nullable(),
    description: z.string().nullable(), highlights: z.array(z.string()),
    skillMentions: z.array(z.string()) })),
  education: z.array(z.object({ qualification: z.string().nullable(), institution: z.string().nullable(),
    start: z.string().nullable(), end: z.string().nullable(), notes: z.string().nullable() })),
  projects: z.array(z.object({ name: z.string().nullable(), role: z.string().nullable(),
    url: z.string().nullable(), start: z.string().nullable(), end: z.string().nullable(),
    description: z.string().nullable(), highlights: z.array(z.string()),
    skillMentions: z.array(z.string()) })),
  certifications: z.array(z.object({ name: z.string().nullable(), issuer: z.string().nullable(),
    issued: z.string().nullable(), url: z.string().nullable() })),
  skillMentions: z.array(z.string()),                                 // includes spoken languages
});
```

This is a sketch: exact helper names and messages are settled at build time. The limits and shapes above are binding.

### Skills: `cv_skill`, entry tags, years and level
- **`cv_skill` stays the only source for matching and market-fit.**
- **Entry tags:** `experience[]` and `projects[]` entries carry `skillIds` (catalog `skill.id`s).
  - **Invariant:** every tag on an entry is a `cv_skill` row of the same CV. `core/cv` keeps this in the same `db.batch()`:
    - tagging an entry with a skill the CV lacks adds the `cv_skill` row (an explicit pick, which satisfies ADR 0017's confirmation rule);
    - removing a skill from the CV strips its tags;
    - on read, a tag with no matching `cv_skill` row is dropped.
  - Tags are presentational: "React · used in 3 roles, 1 project", an optional per-entry "Tech:" line in templates, grounding for later AI suggestions, and the years suggestion.
  - A retired skill stays, marked "retired", until the user removes it.
- **`cv_skill.years`:** an integer 0–40, or null, meaning years of hands-on use (0 = under a year).
  - **Only the user writes it.** The editor offers a suggestion from `suggestYears(content, skillId)`, a pure function. It takes the union of the date ranges of tagged **experience** entries (projects don't count). Overlaps count once, an ongoing entry runs to today, a year-only start counts from January and a year-only end runs to December. Only whole years count, so 1 year and 10 months is 1, and what is still to come doesn't count (2027-01-01).
  - `null` is legitimate: no ⚠ hint ([0020](0020-relevancy-and-market-fit-scoring.md)).
- **`cv_skill.level`:** `A1`…`C2` or `native`, with a `CHECK`. It is allowed **only on `spoken_language` skills** (`core/cv` rejects it elsewhere) and printed in the Languages block. Scoring ignores it.
- There is no self-rated proficiency for other skills.

### Target role
- **`cv.target_title` is dropped.** The table isn't built yet, so this is a correction of 0018's skeleton, not a migration.
  - **`cv.target_role_id`** (nullable) is picked explicitly from the curated roles. It drives market-fit and the insights default, and is never printed.
  - **`basics.headline`** is the printed title, in free text.
- When the headline is empty, picking a role fills it with the role's label in the CV's language. The user can edit it afterwards.
  - **It follows the role until edited:** if the headline still equals the old role's label when the role or the CV language changes, it is replaced by the new label (or by `null` for no role). A headline the user wrote is never touched. Without this, a role changed in P1, where the headline isn't shown, would leave a wrong printed title for P3.
- **No role:** the CV page's market-fit card shows "Pick a target role to see how your CV fits the market", with the picker inline. Insights defaults to role 0. Job match is unaffected.
- Help text: "Not listed? Pick the closest family." Free text from users never feeds `unmapped_term`.

### Cloning
- **The dialog** asks for a name (default "<source> (copy)"), a target role (default the same) and a language (default the same).
- **Copied:** `content` (entry `id`s included), every `cv_skill` row with its years and level, `template`, `template_options`, and `privacyConsent`.
- **Set fresh:** `id`, `created_at`/`updated_at`, `content_schema_version` (latest), and `cloned_from_cv_id` set to the source.
- **Not copied:** snapshots, the `cv_import` link, and active status. A toast offers "Make active".
- **One `db.batch()`:** the conditional `cv` insert (see Limits), then the `cv_skill` rows chunked under 100 parameters. Each `cv_skill` insert selects from the new `cv` row, so it writes nothing if the cap refused the CV. Capability `cv:clone` ([0021](0021-roles-capabilities-and-invites.md)).
- **Cross-language clone:** the same operation with the other `language`. The text is copied as is, while headings, dates and skill labels switch.
  - A dismissible notice shows until the first edit to the text: "Text copied from '<source>'. Translate it into Italian." It shows while `cv.needs_translation` is set and the source is there in another language. A copy into another language sets it; the first change of the words or a dismissal clears it. Settings, skills, tags, the consent flag and a headline that follows the role don't (2027-01-02, [#27](https://github.com/AdrianPaval/jobdash/issues/27); was `updated_at = created_at`, which any save ended, which kept no dismissal, and which the sandbox's finished Italian CV would have met too). While an AI translation has open sections, "Translation: n sections left to review" takes its place (0027).
  - **No schema hook for AI translation:** `cloned_from_cv_id` plus a language difference is enough. "Translate with AI" on that notice belongs to the AI-features design.
- **The headline rule holds for a copy too:** one that is still the role's name follows the copy's role and language. Everything else is copied as it is.
- **A CV that can't be read isn't copied** (`invalid_input`).
- **Lineage:** one level, "Cloned from <name>", linking to the source, in the CV list and the editor header. When the source is deleted, the reference becomes null and the line disappears. Relatives are never synced.

### The active CV and `user_pref`
- **New table `user_pref`**, 1:1 with `user`, owned by `core/account`:

  | Column | Notes |
  |---|---|
  | `user_id` | text, PK, FK → `user`, cascade |
  | `active_cv_id` | text, null, FK → `cv`, `ON DELETE SET NULL` |
  | `scope_remote` | INT 0/1, default 1. Search's Remote toggle, shared with Market insights ([0025](0025-market-insights-catalogue-and-aggregation.md)) |
  | `scope_italy` | INT 0/1, default 1. Search's Italy toggle |
  | `updated_at` | |

  The AI-features design adds `ai_provider_override` here ([0021](0021-roles-capabilities-and-invites.md)'s per-user override). The row is created at signup by `create.after`, or lazily on first write. Built 2026-12-27 ([#7](https://github.com/AdrianPaval/jobdash/issues/7)) with the two scopes only, created on the first write; `active_cv_id` joins it with the `cv` table ([#11](https://github.com/AdrianPaval/jobdash/issues/11)). Opening a link with another scope never changes it, only pressing a toggle does. The data export doesn't exist yet and must include it; `purgeUser` doesn't either, and the row goes with its user by cascade.
- **Defaults:**
  - Both toggles are on ("remote and open to Italy") for everyone.
  - A new member or owner starts with `active_cv_id = null`.
  - **The first CV becomes active automatically:** any create, clone or confirmed import that finds it null sets it, in the same batch. After that, only "Make active" changes it.
- **Deleting the active CV:** in the same batch, the successor is the most recently edited remaining CV in the same language, otherwise the most recently edited one. A toast names it. With none left, the value is null. `ON DELETE SET NULL` is the backstop, and reads never write.
- **No CV (or no active CV):**

  | Surface | Behaviour |
  |---|---|
  | Rail CV select | "No CV yet" with "Create a CV". With CVs but none active: "Choose a CV". |
  | Search | Match column shows "—" with the tooltip "Add a CV to see your match". The default sort becomes **newest**. Chips show importance only (required = solid ink outline, others dashed), with no ✓/✗. |
  | Job detail | No match figure or meter. "Add a CV to see how you match" links to CVs. |
  | Apply next | Manual order works. "Re-sort by match" is disabled with a reason. No reason line. |
  | Market insights | Role 0 by default. No ✓/✗ column, no market-fit card. A Meta line: "Add a CV with a target role to see your coverage". |
  | CVs page | The empty state (drawn by the CV builder prototype). |
- **Sandbox** ([0023](0023-recruiter-sandbox-and-guest-lifetime.md)):
  - `invite` gains **`lang`** (en | it, NOT NULL, default `en`), making 0021's per-invite language explicit.
  - `seedSandbox`'s `lang` is the locale at sign-up (the cookie the invite page set from `invite.lang`; a switch on that page wins).
  - The seed writes `user_pref` with `active_cv_id` = the CV in `lang`. Reset reseeds with the current UI locale and rewrites `active_cv_id`.
  - In P1 only the EN CV exists, so it is the active CV.

### Snapshots
- **`cv_snapshot`** freezes a self-contained bundle:

  | Column | Frozen value |
  |---|---|
  | `content` | upgraded to the latest schema at freeze time |
  | `content_schema_version` | for later upgrades on read |
  | `skills` JSON | `[{skillId, slug, label, category, years, level, rank?}]`, with `label` in the CV's language. `rank` is the skill's place in the order of demand on that day, which is the order it prints in (2027-01-02, [#28](https://github.com/AdrianPaval/jobdash/issues/28)) |
  | `cv_name` | |
  | `target_role` JSON | `{roleId, label}` or null |
  | `language`, `template`, `template_options` | |
  | `content_hash` | SHA-256 of the canonical JSON of everything above, without `rank`: the market moves every day, and an unchanged CV must keep one copy. Applications that share a copy share the order of the first |
  | `cv_id` | null, set null when the CV is deleted |
  | `user_id`, `created_at` | |

  Unique `(user_id, cv_id, content_hash)`.
- **Created** when an application moves to `applied`. The dialog proposes the CV tailored for that job, then the active CV, and allows "No CV recorded". The CV sent can be changed later, and undoing "sent" releases the snapshot ([0029](0029-application-tracker.md)).
- **Deduplicated:** an identical bundle reuses the existing row (`INSERT … ON CONFLICT DO NOTHING`, then the application takes the id by subselect).
- **Deleted** in the same batch as the last application that references it. Never edited.
- **No PDF is stored** ([0005](0005-private-r2-for-cv-files.md)). "View sent CV" re-renders client-side with today's version of its template ("Rendered with today's template"). Tags inside `content` resolve against the frozen `skills`. It is its own read-only page reached from the application: the page at full size, Download PDF, and "Frozen when sent" (CV name, target role, language, skill count), with a link to the current CV, or "The original CV was deleted" when `cv_id` is null.

### GDPR export
- **A ZIP:** `export.json`, `originals/` (R2 import files), and `cv-content.schema.json` generated by `z.toJSONSchema(CvContent)`.
- **Domain-shaped, not table rows.** Catalog references are slugs plus labels (the `skillIds` tags become `skills: ["react", …]`), times are ISO 8601 UTC, and there are no internal integer ids.
  - Top-level keys: `format: "jobdash-export"`, `version`, `generatedAt`, `preferences` (active CV, scope), `cvs[]` (with `content` upgraded to the latest version and `skills[]`), `cvSnapshots[]`, `cvImports[]` (metadata plus file path), then the other modules' sections.
- `core/account.exportData()` builds the ZIP. Each module contributes its own section through an internal function: `exportUser`, `exportInviteUsed`, `exportCvs`, `exportApplications`.
- **As built** (2026-12-30, [#16](https://github.com/AdrianPaval/jobdash/issues/16)): `account`, `signInMethods[]`, `sessions[]`, `inviteUsed`, `preferences`, `cvContentVersion`, `cvs[]` and `applications[]`, without passwords, keys or tokens. Uploads, snapshots and AI data join with their features.
  - The schema in the ZIP is `CvContent`'s, changed as the content is: no entry `id`, `skills` for `skillIds`, and no other field allowed. JSON Schema can't say that an end isn't before its start, nor the 64 KB limit, and it doesn't check that an email or a link is well formed.
  - The active CV is the one with `isActive` in `cvs[]`, not a key of `preferences`.
  - A CV that can't be read has `content: null` and `contentAsStored`, without our IDs too.
  - `export-data.test.ts` finds the tables that lead to a user by foreign keys, or have a `…user_id` column, and fails for one that is neither exported nor left out with a reason. A user's ID kept in any other way (as in `verification`) must be added there by hand, and so must a new column to its export: the test looks at tables only.
- There is no import from an export in v1. JSON Resume output may come later as an extra.

### The import boundary
- The AI fills **`CvImportDraft`** (sketched above), never `CvContent`.
- The pure function **`draftToContent(draft)`**:
  - normalises loose dates to `YYYY-MM`/`YYYY`, or null plus a warning;
  - trims to the limits and flags what it cut;
  - generates entry `id`s;
  - resolves skill mentions through `core/skills`' alias dictionary into **proposed** skills and tags. Unresolved mentions are listed to the user and never sent to the owner's queue.

  It returns `{ content, proposedSkills, proposedTags, unresolved, warnings }`.
- **`cv_import` gains** `draft` JSON (null), `draft_version` and `detected_language`.
  - Confirming creates the CV with only the confirmed skills and tags in one batch, sets `cv_import.cv_id` and clears `draft`. Discarding deletes the row and the original (0028).
  - Unconfirmed imports, original included, are deleted after 30 days by the daily housekeeping step. Deleting a CV deletes its import (0028).
- Import always creates a **new** CV, with `language` defaulting to `detectedLanguage` (for `other`, the user picks EN or IT in the review, 0028).
- **Decided in [0027](0027-ai-feature-catalogue-and-guardrails.md) and [0028](0028-cv-import-pipeline.md):** the prompt, the model tier, native PDF versus `unpdf`/`mammoth` text, retries and fallback, and the import review screen.

### Limits per role

Owner-editable defaults in `app_setting`:

| Limit | Guest | Member | Owner |
|---|---|---|---|
| CVs | 5 (the 2 seeded included) | 20 | 50 |
| Stored imports | 3 | 20 | 50 |
| Import file | PDF/DOCX, ≤ 5 MB, ≤ 10 pages (PDF only), ≤ 30,000 characters of text (0028), checked before any AI call | same | same |
| Snapshots | bounded by applications | same | same |

- **The CV cap is enforced inside the insert:** `INSERT INTO cv … SELECT … WHERE (SELECT COUNT(*) FROM cv WHERE user_id = ?) < ?`. Zero rows means the cap was reached, so parallel clicks can't overshoot (the same pattern as 0021's invite claim). The import cap works the same way on `cv_import`, before the R2 upload.
- At the cap, a calm EN/IT message: "You can keep up to 5 CVs in the demo. Delete one to add another."
- **Until the owner has a page to change them** ([#13](https://github.com/AdrianPaval/jobdash/issues/13)), the CV caps are constants in `core/cv`, not rows of `app_setting` (2026-12-28).

### Module seams ([0022](0022-module-boundaries-and-folder-layout.md))
- **Table ownership:** `core/cv` owns `cv`, `cv_skill`, `cv_snapshot` and `cv_import`; `core/account` owns `user_pref`. No other module touches them.
- **`CvProfile = { cvId, name, language, targetRoleId, skills: { skillId, years }[] }`** is the value that crosses the seam. `core/cv` builds it, through an internal `loadProfile(userId, cvId)`.
  - `core/scoring` takes a `CvProfile` value (its SQL already binds skill ids as a `json_each` array) and never sees a CV table.
  - `core/insights` takes `{ targetRoleId, skillIds }`.
- **The active profile is resolved once per request:** `core.as(actor)` holds a lazy, memoised `activeProfile()` (account prefs → `cv.loadProfile`).
  - `jobs.search`/`jobs.detail`, `applications.applyNext` and `insights.page` use it implicitly, so callers never pass a CV.
  - `scoring.marketFit({ cvId, scope })` on the CV page loads the named CV's profile.
- **Atomic writes across modules use statement builders** that are internal to `core`:
  - `cv.snapshotStatements(userId, cvId)` and `cv.releaseSnapshotStatements(userId, snapshotId)` join `core/applications`' batches;
  - `account.activeCvStatements(…)` joins `cv.create`/`clone`/`delete`/`confirmImport` and `core/sandbox`.
- **`core.as(actor).cv`:** `list`, `get`, `create`, `update`, `clone`, `delete`, `setActive`, `importFile`, `readImport`, `listImports`, `getImport`, `importOriginal` (0028), `confirmImport`, `discardImport`, `completeness`, `suggestYears`.

### Templates and PDF export
Named by [Prototype the CV builder](../planning/issues/27-prototype-cv-builder.md):
- **`letter`** (default): Source Serif 4 name and headings, Source Sans 3 body. **`compact`**: Source Sans 3 throughout, a two-sided header, skills near the top in groups. Both print the same fields.
- **`template_options`:** `techLine` prints "Tech: …" under each experience and project from its tags; `skillYears` prints "React · 4 y". Adding a template or an option is a new enum value or an optional key, so no `content_schema_version` bump.
- **Printed skill order:** by demand in the target role's market (`remote_italy_ok` scope from `user_pref`), then years, then label; without a target role, years then label. The PDF reads demand through `core/insights` at render time, like the editor. Amended 2027-01-01 ([#26](https://github.com/AdrianPaval/jobdash/issues/26)): the page and the PDF use the market that the editor already has open, `scoring.marketFit`, in the scope of the user's toggles, so that the skill rows, the page and the PDF never differ. Options that can't be read count as the default ones.
- **Export:** the proof sheet renders the exact PDF with `@react-pdf/renderer` in the browser; fonts are self-hosted and registered on first use ("Preparing PDF…"), with Italian hyphenation for IT CVs (research 04 §8). Nothing is stored.
- **File name:** the full name with accents stripped and non-alphanumerics as hyphens, else the CV name, then `-CV-<EN|IT>.pdf` (`Alex-Rossi-CV-IT.pdf`).

### `cv` row, as finished

`id` text, `user_id`, `name`, `language` (en | it), `target_role_id` null, `content` JSON, `content_schema_version` INT, `template` (TEXT enum with a CHECK: `letter` | `compact`, default `letter`), `template_options` (JSON, Zod `CvTemplateOptions` = `{ techLine: boolean, skillYears: boolean }`, default `{"techLine":true,"skillYears":false}`), `cloned_from_cv_id` null (set null on delete), `created_at`, `updated_at`. Index `(user_id)`.

### What ships in each phase
Decided in [Decide how a CV gets into P1](../planning/issues/34-p1-cv.md) on 2026-12-25. The schema doesn't change; only the order in which its parts get a UI does.

| Phase | CV features |
|---|---|
| P1 | The **CV form**: name, language, target role, skills with years, and levels for spoken languages. CVs list, New CV, Make active, Delete |
| P2 | The market-fit card (between CV settings and Skills), the fit line in the CVs list, and demand figures on the skill rows, once `market_stat` exists |
| P3 | The page editor, entry tags, years suggestion, templates, PDF export, Duplicate, snapshots |
| P4 | Import and the other AI features (0027, 0028) |

- **A CV made by the form is an ordinary CV.** `cv.create` writes the full row with a complete, valid version 1 `CvContent`: text fields `null`, lists `[]`, `location` as `{ city: null, country: null }`, the headline from the role, `privacyConsent` by language, and the default template and options. P3 opens it with no migration and no upgrader.
- **The form never sends `content`.** It changes `cv` columns and `cv_skill` only; `core/cv` applies the headline rule on the server. So the same form is safe beside a full CV in P3, on phone included.
- **P1's `core.as(actor).cv`:** `list`, `get`, `create`, `update`, `delete`, `setActive`. The caps, the first-CV-becomes-active rule and the successor on delete apply from P1.
- **Everyone uses the same form:** owner, members and guests. Members can be invited from P1; there is no phase gate.
- **The owner's real CV** is typed into the owner's own production account, and nowhere else. There is no import script and no local CV file. The repo, the fixtures, local and preview use only the fictional persona (0023).
- **Phone (<768px):** the form is fully editable, in P1 and after. From P3 only the CV page itself is read-only there.

## Alternatives considered

- **Loading the owner's CV in P1 with a script from a git-ignored file.** Rejected: a private file next to a public repo, a second write path into production, a rerun for every skill change, and nothing for members.
- **Asking for contact details or work history in P1.** Rejected: nothing in P1 shows them, so it would collect personal data without a use.

- **Custom sections, or JSON Resume wholesale.** Rejected: editor and template cost, and JSON Resume's own skills list clashes with `cv_skill`. Field names are borrowed where they fit.
- **A `languages[]` list in `content`.** Rejected: it duplicates `cv_skill`, and spoken languages wouldn't match postings.
- **Markdown or a rich-text editor.** Rejected: a parser in both the preview and the PDF, sanitisation, and an XSS surface.
- **Full dates or epoch-ms dates; months always required.** Rejected: false precision, and imports and memory lack months.
- **Strict required fields at save time.** Rejected: autosave would fail mid-typing.
- **Bilingual fields in one CV.** Rejected: twice every field. Research 04 recommends separate documents.
- **Batch rewrite migrations.** Rejected: D1 has no transactions, it would rewrite data the user never touched, and immutable snapshots couldn't be rewritten anyway.
- **Free-text skills in entries, or tags as the only home of skills.** Rejected: the first loses "where you used X" and derived years; the second strands untagged skills and makes scoring read JSON.
- **Self-rated proficiency; automatically stored years; fractional years.** Rejected: subjective, silent ⚠ hints, false precision.
- **Keeping `target_title` next to `headline`, or mapping a title to a role automatically.** Rejected: two vague titles, and a hidden guess behind a score.
- **Clearing the target role on clone.** Rejected: same-role clones (an EN/IT pair, a company-specific variant) are normal.
- **A "translation pair" link, or AI translation at clone time.** Rejected: sync logic, and a P4 cost with no review flow yet.
- **Storing the active CV in a cookie, a `user` column, `cv.is_active`, or a key/value settings table.** Rejected: per device and stale; a loop of foreign keys on an auth table; two writes and no home for the toggles; untyped JSON.
- **Choosing a successor at read time.** Rejected: pages would write or keep guessing.
- **Snapshots of skill ids only; PDFs in R2; one snapshot per application.** Rejected: history would change as the catalog changes; storage plus a purge path; duplicates.
- **Raw table dumps, or JSON Resume as the export.** Rejected: internal ids; lossy.
- **The AI filling `CvContent` directly; drafts kept only client-side.** Rejected: optional fields and refinements break strict output, and a refresh would waste a paid call.
- **No caps; a check followed by an insert.** Rejected: a guest script could fill D1 and R2; races without transactions.
- **Scoring joining `cv_skill`; pages passing the active CV to every call; `core/cv` writing snapshots in its own batch.** Rejected: it crosses ownership; the same composition on five surfaces; an "applied" application without its snapshot.
- **A photo field; a free-text legal footer.** Rejected: cost and bias; outdated legal text that nobody translates.

## Consequences

- **Amends [0018](0018-core-data-model.md):**
  - `cv` loses `target_title`;
  - `cv_skill.level` gains a CHECK;
  - `cv_snapshot` gains `content_schema_version`, `cv_name`, `target_role`, `content_hash` and the unique key;
  - `cv_import` gains `draft`, `draft_version` and `detected_language`;
  - `invite` gains `lang`;
  - new table `user_pref`;
  - the statement "`content` doesn't duplicate skills" now reads: `content` references skills only through tags that are a subset of `cv_skill`.
- **Amends [0020](0020-relevancy-and-market-fit-scoring.md):** "not enough data" loses its free-text-title branch (a CV either has a `target_role_id` or none). Scoring takes a `CvProfile` value.
- **Extends [0021](0021-roles-capabilities-and-invites.md):** CV and import caps in `app_setting`; `invite.lang`; `ai_provider_override` will live in `user_pref`.
- **Extends [0022](0022-module-boundaries-and-folder-layout.md):** table ownership per module; `core/account` owns `user_pref` and `exportData`; `activeProfile()` is memoised inside `as(actor)`; statement builders for cross-module batches.
- **Extends [0023](0023-recruiter-sandbox-and-guest-lifetime.md):** the seed writes `user_pref`, entry tags, years (with one deliberate ⚠ case and two blanks), CEFR levels on two spoken languages, and `privacyConsent` on the IT clone.
- **Settles [0025](0025-market-insights-catalogue-and-aggregation.md)'s "one shared per-user setting":** `user_pref.scope_remote`/`scope_italy`, both on by default.
- **DESIGN.md** gains the no-CV states. The CV builder prototype drew the editor ("Paper" with an entry tray), the CV list, the empty state, the New CV and clone dialogs, the translate notice, the PDF proof sheet, the sent-CV page, the needs-repair view, the phone (read-mostly; settings and skills made editable on 2026-12-25) and the import and AI hooks; DESIGN.md records them.
- **Tests:**
  - upgrader chain and `parseCvContent` fixtures;
  - `draftToContent`, `suggestYears` and `cvCompleteness` as pure unit tests;
  - the tag ⊆ `cv_skill` invariant at the workerd tier;
  - the conditional-insert cap under parallel calls;
  - snapshot dedup and release;
  - successor choice on delete;
  - the export round trip against the generated JSON Schema;
  - a CV created by the P1 form passes `parseCvContent` and raises only completeness warnings;
  - the headline follows the role and the language until the user edits it.
- **To verify, first thing in the ticket named:**
  - ~~`INSERT … ON CONFLICT DO NOTHING` followed by an `UPDATE … SET cv_snapshot_id = (SELECT …)` in one D1 `batch()` (fallback: compute the hash and look up first, accepting a duplicate row on a race)~~ **Yes** (2027-01-02, [#28](https://github.com/AdrianPaval/jobdash/issues/28)): two applications with an unchanged CV share one row, and it stays when its CV is deleted;
  - ~~the conditional `INSERT … SELECT … WHERE (SELECT COUNT(*)…) < ?`, followed by `cv_skill` inserts that select from it, in one batch~~ **Yes** (2026-12-26), see Verified below;
  - ~~`z.toJSONSchema(CvContent)` output with the transforms and refinements (fallback: a hand-kept JSON Schema checked by a test)~~ **Yes** (2026-12-30, [#16](https://github.com/AdrianPaval/jobdash/issues/16)): with `io: "input"` it works, and an exported CV is checked against it in a test. It leaves the refinements out, see GDPR export above;
  - ~~a per-module schema export plus an ESLint import rule that enforces table ownership cheaply (fallback: a code-review checklist item)~~ **Yes** (2026-12-26): one `@jobdash/db/schema/<module>` entry per owner, and `jobdash/import-boundaries` lets only that core module import it. A schema file without a named owner is refused. Drizzle's `db.query` is refused in `core`, because it reaches every table without an import. Raw SQL that names another module's table isn't caught, so that part is in the review checklist (CONTRIBUTING.md);
  - from the CV builder prototype: ~~`@react-pdf/renderer` lazy-loaded in the OpenNext client build (chunk size, first render of a two-page CV with both registered font families on a mid-range phone, the Italian hyphenation callback)~~ (2027-01-01, [#26](https://github.com/AdrianPaval/jobdash/issues/26)): works, with its layout engine converted, see Verified below; ~~and `field-sizing: content` support with the auto-grow fallback~~ (2026-12-31, [#24](https://github.com/AdrianPaval/jobdash/issues/24)): not needed, see Verified below.

## Verified (2026-12-26)

- **The capped insert holds under parallel calls: yes.** Of two calls for the last free slot, one goes in and the other gets `cap_reached`, on workerd's local D1. The cap is never passed, and no child row is written without its parent. The fallback isn't needed.
- **It is one helper,** `insertCapped` in `packages/core`, with a kept test on two test-only tables shaped like `cv` and `cv_skill`. [#11](https://github.com/AdrianPaval/jobdash/issues/11) uses it for the real ones.
- **A refused insert doesn't stop the batch.** Zero rows isn't an error, so every child insert carries its own `WHERE EXISTS` on the parent.
- **Drizzle can't put `db.run(sql)` in a D1 `batch()`;** `db.insert(table).select(sql)` works.

## Verified (2026-12-28)

- **The skill picker on a real Android phone (Chrome): yes, upright.** The list shows in full above the keyboard, and adding a skill keeps the keyboard open and the focus in the field.
- **Held sideways it is tight.** The keyboard leaves about 100px, so the field moves to the very top and the list shrinks to one option at a time, which scrolls. The full-screen sheet wouldn't have more room, so the fallback isn't used.
- **Not checked yet: a real iPhone (Safari).** An emulated phone can't show it, because it has no on-screen keyboard.

## Verified (2026-12-31)

- **Fields that grow with their text don't use `field-sizing: content`.** Some browsers lack it, so the fallback was needed anyway, and it works in all of them: the box around a field holds the same text, unseen, and the field lies over it. One way, so one thing to test.
- **How the text is saved ([#24](https://github.com/AdrianPaval/jobdash/issues/24)):** `cv.update` takes `text`, with only the fields that changed (`fullName`, `headline`, `email`, `phone`, `city`, `summary`), and writes them into the stored document if that is still the one it read. So two tabs only meet in the same field, where the last one wins, and what the editor doesn't show yet stays as it is.
- **Work experience is saved as one field,** the whole list in its order, so moving, sorting and Undo need nothing of their own. Two tabs that both change jobs overwrite each other's; the last one wins. Each job and project comes with its tags (2027-01-01, see below).
- **The editor checks that a start isn't in the future,** with the user's own month. The server doesn't, as said under Dates.
- **The headline rule stays on the server.** When a new role or language changes the headline, the answer to that save says so (`newHeadline`) and the page shows it, unless the user typed another one meanwhile. A headline sent in the same save wins.
- **A document that can't be read takes no text.** Its settings and skills can still change, beside the "needs repair" view (2027-01-01, [#25](https://github.com/AdrianPaval/jobdash/issues/25)). `cv.get` gives what is stored, untouched, with the place and the kind of the first thing that doesn't fit, and logs only those two: never the text. `cv.listDamaged` names these CVs for the list, apart from `cv.list`, which every page asks for.
- **What is missing is counted in the browser** ([#25](https://github.com/AdrianPaval/jobdash/issues/25), 2027-01-01): `cvCompleteness` runs on the page as it stands, typed but not yet saved. It also warns about a project without a name or a start, a school without its name or a start, and a certification without a name.
- **How tags are saved** ([#25](https://github.com/AdrianPaval/jobdash/issues/25), 2027-01-01): `skillIds` is a field of the entry that is sent, so Undo brings a removed job back with its tags. An entry sent without `skillIds` comes from a page that was open before tags existed, and keeps those that are stored.
  - In the batch of the save, a tag that the CV lacks goes into `cv_skill` without years, and one that is there keeps its years. A removed skill is taken out of every entry, and when one save both tags and removes a skill, it is removed.
  - A tag that would make more than 80 skills is refused with the whole save. A spoken language is no tag.
  - Two tabs: a job sent with the tag of a skill that the other tab removed puts the skill back, because the last one wins.
  - `suggestYears` and the count of roles and projects are in `@jobdash/core/years`, so the editor works them out while the dates are typed.
- **Printed skills** are ordered by years, then label, until demand exists ([#20](https://github.com/AdrianPaval/jobdash/issues/20)).

## Verified (2027-01-01): the PDF

[#26](https://github.com/AdrianPaval/jobdash/issues/26). Tried in a small app under our own Content Security Policy, then built.

- **The layout engine had to be converted.** `@react-pdf/renderer` lays pages out with Yoga, which comes as WebAssembly, and our `script-src` ([0015](0015-static-security-headers.md)) blocks that. Allowing it takes `'wasm-unsafe-eval'` on every page, so Yoga is converted to plain JavaScript instead: `apps/web/vendor/yoga`, written by `scripts/convert-yoga.ts` with Binaryen's `wasm2js`. `next.config.ts` puts it in the place of `yoga-layout/load`. A test fails when an update of the library brings another Yoga; then the script runs again. The policy has no new source.
- **Size:** the first export downloads about 1.5 MB, compressed: 440 kB for the library with the two templates, 540 kB for pdf.js, which draws the preview, and 490 kB of fonts. It is asked for when the sheet opens and never before: a journey checks that Search asks for none of it, and the Worker's bundle has none of it.
- **Time,** for two pages: 0.6–1 second the first time on a computer and 0.3 seconds after that. On a simulated mid-range phone 5 seconds, then 1.2–1.6. On a slow one 14, then about 3.
- **The preview is drawn by pdf.js** on canvases, from the same file that is downloaded. A frame with the PDF would need a new source in the policy, and phones don't show one. Its build for older browsers is used. Where it still fails, the sheet says so and the download works.
- **Fonts:** Adobe's own WOFF files of Source Sans 3 (400 and 700) and Source Serif 4 (700), unchanged, in `features/cv/pdf/fonts` with their licence. They cover Latin, Greek and Cyrillic. A character that they lack, such as an emoji or Chinese, doesn't print.
- **No joined letters.** A joined "fi" is one sign in the file, and one of the readers tried took "Profilo" for "Proflo". Programs that read CVs may do the same, so ligatures are off.
- **Hyphens:** an Italian CV's words are cut between syllables by `@react-pdf/hyphenate`. Titles, addresses and names such as "TypeScript" stay whole. English words are never cut, unless one is longer than a line may be.
- **Page breaks:** a section's heading stays with its first entry's title, and a title with four lines under it. A highlight is never split.
- **One source for the words:** `printCv` in `features/cv` makes what a CV prints, for both templates and for the page to read on a phone.
