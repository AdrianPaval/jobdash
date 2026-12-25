Type: grilling
Status: resolved
Assignee: claude (session 2026-12-23, CV content schema grilling)
Blocked by:
Map: ../map.md

# Decide the CV content schema, cloning and the active CV

## Question

What exactly is a CV's `content` document, how does a CV relate to its skills, clones and snapshots, and where does the per-user **active CV** live?

[ADR 0018](../../adr/0018-core-data-model.md) left `cv.content` as "one Zod-validated document: profile, experience, education, projects…; the exact schema comes from the CV builder design". Since then, matching, market-fit, insights and sandbox seeding have all come to depend on the CV.

The answer should cover:
- **The schema:**
  - the sections and fields of `cv.content` (profile/summary, contact, experience, education, projects, languages, certifications, links…), which are required, and their limits (lengths, item counts);
  - rich text or plain text, and dates as month precision;
  - how one CV maps to one `language` (EN or IT), with no mixed-language documents;
  - the Zod schema as the single source, and how `content_schema_version` migrates stored documents.
- **Skills:**
  - `cv_skill` stays the only home of a CV's skills ([0018](../../adr/0018-core-data-model.md)), user-confirmed ([0017](../../adr/0017-skill-extraction-and-normalization.md));
  - whether experience entries reference skills (by id) so the editor and the AI features can show "where you used React", or stay free text;
  - what `years` and `level` mean and who fills them, given ADR 0020 shows years only as a ⚠ hint.
- **Target role:** `target_role_id` against free-text `target_title`, and what the UI does when only a title is set (market-fit needs a role, [0020](../../adr/0020-relevancy-and-market-fit-scoring.md)).
- **Cloning:**
  - what a clone copies (content, skills, template, target role) and what it resets;
  - whether cloning into the other language is a plain copy the user translates, or reserves a hook for the AI features;
  - `cloned_from_cv_id` lineage display.
- **The active CV:**
  - where it is stored (a `user` column, a settings row, or a cookie, given ADR 0008's cookie-based locale);
  - the default for a new account and after the active CV is deleted;
  - the rule when a user has no CV (Search, Apply next and Market insights already show "no active CV" states);
  - how ADR 0023's seed sets it to the persona CV in the invite's language.
- **Snapshots and export:** exactly what `cv_snapshot` freezes (content, skills, template, language), and the CV's shape in the GDPR export.
- **The import boundary:** the shape an imported PDF/DOCX must be parsed into (this schema), leaving prompts and parsing to the AI-features design.
- **Limits:** CVs per user, per role (owner/member/guest, [0021](../../adr/0021-roles-capabilities-and-invites.md)).

Keep the glossary in step (GLOSSARY.md: CV, CV content, Clone, Template, CV snapshot). Output: an ADR (amending 0018), with the Zod schema sketched in it.

## Answer

Resolved 2026-12-23 by grilling with the owner, who accepted every recommendation (20 questions, asked one at a time). Full record: [ADR 0026](../../adr/0026-cv-content-schema-cloning-and-active-cv.md), with the Zod schema sketched in it. It amends [ADR 0018](../../adr/0018-core-data-model.md) and [ADR 0020](../../adr/0020-relevancy-and-market-fit-scoring.md), and extends [0021](../../adr/0021-roles-capabilities-and-invites.md), [0022](../../adr/0022-module-boundaries-and-folder-layout.md), [0023](../../adr/0023-recruiter-sandbox-and-guest-lifetime.md) and [0025](../../adr/0025-market-insights-catalogue-and-aggregation.md). The new terms are in [GLOSSARY.md](../../../GLOSSARY.md); the no-CV states are in DESIGN.md.

- **Schema:**
  - fixed sections: `basics`, `summary`, `experience`, `education`, `projects`, `certifications`, `privacyConsent`;
  - skills **and spoken languages** only in `cv_skill`;
  - plain text with `highlights[]`;
  - `YYYY-MM`/`YYYY` dates, `end: null` = present, the user's own order;
  - lenient saving, with hard Zod limits (80 skills, 64 KB) and `cvCompleteness()` warnings;
  - a stable `id` on every entry;
  - no photo or date of birth; an IT-default privacy-consent line.
- **Language:** one per CV, editable. It drives headings, dates and skill labels, not the UI.
- **Versioning:** `CvContent` in `core/cv` is the single source. Documents are upgraded on read and snapshots never rewritten; a document that fails opens as "needs repair".
- **Skills:**
  - entry `skillIds` tags are always a subset of `cv_skill`, and scoring reads only `cv_skill`;
  - `years` is user-entered (0–40, or null), with a suggestion from the union of tagged experience dates;
  - `level` is CEFR or native, spoken languages only.
- **Target role:** `target_title` is dropped. `target_role_id` is an explicit pick, and `basics.headline` is the printed title. With no role, a prompt replaces market-fit.
- **Clone:**
  - a full copy of content, skills and template, with a fresh id and timestamps;
  - no snapshots or import link, and not made active;
  - a cross-language clone is a plain copy with a "translate it" notice and no AI hook in the schema;
  - lineage is one level and disappears when the source is deleted.
- **Active CV:**
  - new `user_pref` table (`active_cv_id` set null on delete, plus Search's Remote/Italy toggles, both on by default), owned by `core/account`;
  - the first CV becomes active automatically, and deleting the active CV hands over to the newest CV in the same language;
  - no-CV states defined per surface;
  - `invite.lang` added, and the seed uses the locale at sign-up.
- **Snapshot:** a self-contained bundle with resolved skill labels, deduplicated on `(user_id, cv_id, content_hash)`, deleted with its last application. No stored PDF.
- **Export:** a ZIP with a domain-shaped `export.json` (slugs, ISO times), the originals and a generated JSON Schema. Each module writes its own section.
- **Import:**
  - the AI fills a flat `CvImportDraft`, and the pure `draftToContent()` maps it to proposed content, skills and tags;
  - the draft is held in `cv_import` until confirmed, and cleared after 30 days;
  - import always creates a new CV;
  - prompts and the extraction branch are left to the AI-features design.
- **Caps:** guest 5 CVs / 3 imports, member 20 / 20, owner 50 / 50, in `app_setting`. Files ≤ 5 MB and ≤ 10 pages. Enforced inside a conditional `INSERT … SELECT`.
- **Seams:**
  - each table has one owner module;
  - scoring takes a `CvProfile` value;
  - the active profile is memoised per request in `as(actor)`;
  - `core/cv` statement builders join `applications`' batches.
- **Phase 0 checks added:**
  - `ON CONFLICT DO NOTHING` plus a subselect update in one `batch()`;
  - the conditional cap insert with dependent `cv_skill` inserts in one batch;
  - `z.toJSONSchema(CvContent)` with transforms and refinements;
  - a cheap per-module schema export plus a lint rule for table ownership.
- **Raised:**
  - how the owner gets a CV in P1, before the builder exists: the P1 slice of the CV builder, or `pnpm db:seed` (added to the map's fog under the phased breakdown);
  - the template set, which is for [Prototype the CV builder](27-prototype-cv-builder.md).
