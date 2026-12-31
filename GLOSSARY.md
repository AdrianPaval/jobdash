# Glossary

The agreed vocabulary of the job dashboard. Code, tickets, ADRs and UI copy use these terms. Tables are defined in [ADR 0018](docs/adr/0018-core-data-model.md). Decided in [Decide the core domain model and glossary](docs/planning/issues/09-domain-model.md). This file moves to the repo root once the repo exists.

Columns: **Term** · **Definition** · **Code** (table, column or type) · **IT UI label** (blank = internal, never shown) · **Avoid** (synonyms not to use).

## Jobs and sources

| Term | Definition | Code | IT UI label | Avoid |
|---|---|---|---|---|
| Source | An official API or feed we ingest from. Its behaviour is defined in code; only its runtime state is stored. | `source`, `source_key` | Fonte | provider, board (except in "ATS board"), feed (for the entity; for one that lists many employers, see "Feed") |
| Feed | A source that lists the jobs of many employers (Jobicy, Remote OK, We Work Remotely, iProgrammatori.it), as opposed to an ATS board. | `feeds` in `core/sources` | | job board, aggregator |
| Adapter | The code module for one source: raw schema, mapper to `NormalizedPosting`, limits. Its interface is one `fetchPage(cursor, http)` call (ADR 0022). | `apps/ingest/src/adapters/<key>` | | connector, scraper |
| Ingest run | One execution of the daily ingestion Workflow, by cron or by hand. | `ingest_run` | | sync job, crawl |
| Purge | Deletes everything we have from one source: postings, descriptions and raw files. Saved jobs become external. | `purge_requested_at`, `purgeSource` | Eliminare i dati di una fonte | reset, clean-up |
| Source run | One source's part of an ingest run, with status `ok`, `degraded` or `failed`. | `source_run` | | |
| Posting | One source's record of a job opening, unique on (source, source id). Internal only. | `posting` | | listing, ad, vacancy |
| Job | The canonical, deduplicated opening that users search, save and apply to. Groups one or more postings. | `job` | Annuncio | posting (in UI), listing, vacancy, offer |
| Representative posting | The posting a job is shown from: the employer's own when a board has it, otherwise the richest. Its title, salary and description are shown, and skills are extracted from it. | `job.representative_posting_id` | | primary, master |
| Fingerprint | The deterministic key (company + title + location bucket) that groups postings into a job within 30 days. | `job.fingerprint` | | hash, dedup id |
| Company | The employer, matched on a normalized name. | `company`, `name_key` | Azienda | employer, organization |
| Work mode | Remote, hybrid, onsite or unknown. | `work_mode` | Modalità di lavoro | |
| Eligible countries | Countries a remote posting accepts. Empty means worldwide. | `eligible_countries` | | regions |
| Scope | Which jobs a search covers, set by two filters, Remote and Italy, that combine as AND. Global is both off. Also an insight dimension. | `scope`, `is_remote`, `italy_eligible` | Da remoto · Italia · Globale | region, area |
| Closed | A posting the source no longer offers, or a job whose postings are all closed. Kept for insights, hidden from search. | `closed_at`, `close_reason` | Chiuso | expired (except as a close reason), deleted |
| New | A job first seen in the last 24 hours, unless it came with a source's backlog. | `JobRow.isNew` | nuovo | recent, latest |
| Reopened | A closed posting that reappeared in its source. | `reopened_count` | | |
| Pruning | Removing a description 90 days after its job closed. | `posting_description` | | archiving |
| Attribution | The credit and link to a job's sources, computed when displayed. | `core/jobs/attribution.ts` | Fonte: … | |
| ATS | An applicant tracking system that hosts employers' job boards. | `ats`, `KNOWN_ATS` | | system, platform |
| ATS board | One employer's public job board on an applicant tracking system (Ashby, Greenhouse, Lever, Recruitee, Workable). Each board is its own source, keyed `<ats>:<slug>`. ADR 0019. | `source.key`, `source.adapter`, `source.name` | | company feed, career scraper |
| Company list | The owner-maintained, versioned config of ATS boards to ingest. | `apps/ingest/config/companies.ts` | | target list, watchlist |
| Permission record | The provider's written permission, committed to the repo; a source flagged `requiresPermission` can't be enabled without it. | `docs/source-permissions/<source>.md` | | licence (unless a formal licence) |
| Purge | Deleting every posting, description and raw file of one source, e.g. on licence revocation. Different from pruning. | purge action | | wipe, prune |

## Skills and roles

| Term | Definition | Code | IT UI label | Avoid |
|---|---|---|---|---|
| Skill | One entry in our curated taxonomy, with EN/IT labels and one category. | `skill` | Competenza | tag, keyword, ability |
| Skill category | The fixed coarse type of a skill (programming language, tool, soft skill, spoken language…). | `skill.category` | Categoria | |
| Taxonomy | Our curated set of skills and roles, versioned, checked against O*NET. | `app_setting` (version) | | ontology |
| Alias | Another name for a skill or role, in any language. | `skill_alias`, `role_alias` | | synonym (in code) |
| Match key | The normalized form used to look up aliases (lowercase, no diacritics or punctuation). | `match_key` | | slug |
| Ambiguous alias | A short alias (Go, R, C…) that the dictionary skips and only the LLM resolves. | `is_ambiguous` | | |
| Role | A curated role family (e.g. Frontend Developer) that groups job titles. | `role`, `job.role_id` | Ruolo | job title (for the entity), position, category |
| Taxonomy version | The number of the skill and role lists that a job was read with. A newer one makes the next run read the open jobs again. | `job.taxonomy_version`, `app_setting` | | |
| Seniority | The level parsed from a job title: intern, junior, mid, senior, lead, unknown. | `job.seniority` | Livello | grade, rank |
| Job skill | A skill a job asks for, with importance, years, method and the original mention. | `job_skill` | | requirement (in code) |
| Importance | Required, preferred or unspecified. | `importance` | Richiesta · Preferibile | priority, weight |
| Extraction method | How a job skill was found: dictionary, LLM, or both. | `method` | | |
| Skills status | Where a job is in extraction: pending, dictionary, done, llm_skipped. Until the AI step exists, `dictionary` is the last one. | `job.skills_status` | | |
| Extractor version | The model + prompt version that produced a job's LLM skills. | `extractor_version` | | |
| Unmapped term | A skill mention or title that matched nothing, awaiting owner review. | `unmapped_term` | | unknown skill, orphan |
| Review queue | The owner admin page listing unmapped terms seen at least 3 times. | admin route | | |

## CVs and applications

| Term | Definition | Code | IT UI label | Avoid |
|---|---|---|---|---|
| CV | A user's structured CV, in exactly one language (EN or IT), usually aimed at one target role. ADR 0026. | `cv` | CV | resume, profile |
| CV form | The fields matching needs: CV name, language, target role, skills with years, and language levels. The whole CV screen in P1; since #24 it sits beside the page editor, and on a phone it is what can be edited. Its two parts never edit CV content directly. ADR 0026. | `cv` columns, `cv_skill` | | minimal CV, mini CV, quick CV |
| CV language | The language a CV's text is written in. It drives the CV's printed headings, dates and skill labels, not the UI. | `cv.language` | Lingua del CV | locale (for this) |
| Active CV | The one CV a user's match %, ✓/✗ chips, Apply next reasons and insights ✓/✗ are computed against. The first CV becomes active automatically; deleting it hands over to the newest CV in the same language. | `user_pref.active_cv_id` | CV attivo | current CV, default CV, primary CV |
| CV content | The CV's plain-text structured document: basics, summary, experience, education, projects, certifications and the privacy-consent flag. Validated by the `CvContent` Zod schema, upgraded on read. Holds no skills except tags. ADR 0026. | `cv.content`, `CvContent` | | body, data, resume JSON |
| Content schema version | The `CvContent` version a stored document was written with. Reads upgrade it through pure upgraders; writes store the latest. | `content_schema_version` | | revision |
| Entry | One item in a list section of CV content (an experience, education, project or certification item), with a stable `id`. | `content.experience[i]` etc. | Voce | row, item, block |
| Headline | The free-text professional title printed under the name on a CV. Not the target role, but filled with the role's label, and follows it until the user edits it. | `content.basics.headline` | Titolo professionale | target title, job title (for this) |
| Highlights | The bullet lines of an experience or project entry, one plain string each. | `highlights[]` | Punti salienti | bullets (in code), achievements |
| Skill tag | A CV skill linked to an experience or project entry, showing where the skill was used. Always also a CV skill of the same CV. | `entry.skillIds` | | entry skill, keyword |
| Completeness | The warnings a CV raises for missing essentials (name, contact, an entry's role or start). Never blocks saving or export. | `cvCompleteness()` | Completezza | validation (for this) |
| Privacy consent line | The fixed, versioned Italian-style data-processing authorisation a CV can print at the end. On by default for IT CVs. | `content.privacyConsent` | Autorizzazione al trattamento dei dati | footer, disclaimer |
| CV skill | A skill the user confirmed on a CV, including spoken languages. The only source for matching and market-fit. | `cv_skill` | Competenza | |
| Skill years | Years of hands-on use the user entered for a CV skill (0 = under a year). Optional; the editor suggests a value from tagged experience dates. Only drives ADR 0020's ⚠ hint. | `cv_skill.years` | Anni di esperienza | seniority, experience level |
| Language level | The CEFR level (A1–C2) or "native" of a spoken-language CV skill. Only spoken languages have one. | `cv_skill.level` | Livello | proficiency, rating |
| Target role | The curated role a CV is aimed at, picked explicitly. Drives market-fit and the insights default; never printed. | `cv.target_role_id` | Ruolo target | target title |
| CV profile | The value other modules receive for a CV: id, name, language, target role and skills with years. Built by `core/cv`. | `CvProfile` | | CV DTO |
| Clone | A new, independent CV fully copied (content, skills, template and options) from an existing one, usually for another target role or language. Not made active; never synced with its source. | `cv.cloned_from_cv_id` | Duplica | copy, fork, version, translation |
| Lineage | The "Cloned from …" link from a clone to its direct source, shown one level deep; gone when the source is deleted. | `cloned_from_cv_id` | Duplicato da | history, parent (in UI) |
| CV snapshot | An immutable, self-contained copy of a CV (content, resolved skill labels, target role, name, language, template and options) taken when an application is marked as sent. Identical copies are shared; deleted with its last application. | `cv_snapshot` | Versione inviata | version, revision |
| CV import | An uploaded PDF/DOCX original, its state and, until confirmed, its draft. Always creates a new CV. ADR 0028. | `cv_import` | Importa CV | upload (for the entity) |
| Import draft | The AI's parse of an import, in the flat `CvImportDraft` shape, mapped by `draftToContent` into proposed content, skills and tags. Becomes a CV only when the user confirms. | `cv_import.draft` | Bozza importata | parsed CV, result |
| Import state | Where an import is: `needs_choice` (waiting for the user), `reading`, `ready` (draft to review), `failed` or `confirmed`. Replaces uploaded/parsed. | `cv_import.status` | Da scegliere · In lettura · Da rivedere · Non riuscita · Importato | parsing status, job |
| Waiting / Not started | Labels for a stored import nobody has read yet (`reading` with no attempt), while another import is, or isn't, being read. Not states. | derived | In attesa · Da avviare | queued, pending |
| Unfinished import | An import not yet confirmed. Listed in its own group above the CVs. | `status != 'confirmed'` | Importazione da completare | draft CV |
| Original file | The uploaded PDF or DOCX in R2. Lives only as long as its import or the CV made from it. | `cv_import.r2_key` | File originale | attachment, source |
| Text path | Import from locally extracted text, with contact details replaced by placeholders before the AI call. The default. | `input_mode = text` |  | OCR, parsing |
| Whole-file path | Import by sending the PDF itself, unredacted, because its text is missing or garbled. Only after the user agrees, for one provider and one attempt. | `input_mode = file` | Invia l'intero file | native path, vision mode |
| Garbled text | Extracted text in which over 5% of the characters are unreadable, usually from a broken font. Treated like a scan. | `choice_reason = garbled` |  | corrupt (for this) |
| Read attempt | One claimed run of extraction plus the AI call, with its own id. Counts as interrupted after 3 minutes. | `cv_import.attempt_id` |  | job, run |
| Template | The visual layout of a CV's page and PDF: `letter` (default, serif headings) or `compact` (sans, denser, skills near the top). Fixed set (CHECK enum). | `cv.template` | Modello · Lettera · Compatto | theme, design, classic |
| Template options | Per-CV print switches shared by every template: the "Tech:" line under entries and years next to skills. Copied on clone, frozen in snapshots. | `cv.template_options` | Opzioni di stampa | settings (for this) |
| Proof sheet | The slide-over that shows the exact PDF before download, with the file name and the once-per-CV completeness check. The editor page is only a close approximation of it. | | Esporta il PDF | preview (for this) |
| Needs repair | The read-only state of a CV whose saved content fails validation even after upgrading; its data is shown, never dropped. | `parseCvContent` issue | Da riparare | broken, corrupt |
| CV cap | The most CVs (and stored imports) a role may keep: guest 5/3, member 20/20, owner 50/50. Enforced inside the insert. Constants in code until the owner can change them (#13). | `CV_CAPS`, later `app_setting` | | quota |
| Application | A user's tracked interest in a job, from saved to final outcome. | `application` | Candidatura | submission, apply |
| Application status | One of six: saved, applied, interviewing, offer, rejected, withdrawn. ADR 0029. | `application.status` | Salvata · Inviata · Colloqui · Offerta ricevuta · Rifiutata · Ritirata | stage, pipeline step |
| Saved job | An application in status `saved`. | `status = 'saved'` | Salvata | bookmark, favourite |
| Sent states | The five statuses after `saved`. Any move between them is allowed. | `status != 'saved'` | Inviate | submitted |
| Active / Finished | The Applications page's two views: applied, interviewing and offer; or rejected and withdrawn. Never "closed", which is for jobs. | `list(view)` | In corso · Concluse | open, closed, archived |
| Application event | One dated move of an application into a sent state. Records what happened, not what was clicked; the day is editable. | `application_event` | Cronologia | log entry, activity |
| Tracking strip | An application's history drawn as dated stops, in the order they happened. Going back adds a stop. DESIGN.md. | | Cronologia | timeline, stepper, progress bar |
| Last stop | The strip's short form: mark, state and day. It marks a sent job on a Search row, where a saved one has the postmark. | | | badge, status pill |
| Edit history | The dialog that changes the days of an application's moves and drops the latest ones, all on Save. | `applications.editHistory` | Modifica cronologia | |
| Mark as sent | Recording that the user applied, with the CV and the day. Freezes the CV snapshot. | `applications.markSent` | Segna come inviata | apply, submit |
| Not sent after all | Undoing "Mark as sent": back to saved, snapshot released. Only while `applied` is the sole event. | `applications.undoSent` | In realtà non inviata | revert, withdraw (for this) |
| No CV recorded | A sent application with no snapshot, chosen by the user. | `cv_snapshot_id IS NULL` | Nessun CV registrato | missing CV |
| Next step | The one upcoming date on an application, with an optional label: an interview, a follow-up. "Overdue" once its day has passed. | `application.next_step_on`, `next_step_label` | Prossimo passo · In ritardo | reminder, task, deadline |
| Notes | The user's private plain text on an application. Never sent to AI. | `application.notes` | Note | comments |
| No reply | A derived mark on an application still `applied` after 21 days. Not a status. | `core/applications` constant | Nessuna risposta da {n} giorni | ghosted, stale |
| No longer listed | The mark on an application whose job has closed. Says nothing about the outcome. | `job.closed_at`, `external_closed_on` | Non più pubblicato | expired, closed (in UI for this) |
| Tailored copy | A CV cloned by "Tailor a CV for this job", which remembers that job and is proposed first when marking it as sent. | `cv.tailored_for_job_id` | Adattato per | job CV, version |
| External application | An application to a job not in our data, entered by hand (title, company, optional link), or left behind when its job was purged. | `application.external_*` | Candidatura esterna | manual job |
| Apply next list | The user's ordered list of saved jobs to apply to, external ones included. Jobs no longer listed sit in a group below it. | `sort_order` + score | Da candidarsi | to-do, queue |
| Match highlighting | Marking the skills on a job that the active CV has. | `isOnCv` | Competenze in comune | |
| Market-fit score | How well a CV covers the skills that postings for its target role ask for: covered demand ÷ total demand over the top 30 skills. "Market fit" on a page. Not a comparison with other people's CVs. | ADR 0020 | Aderenza al mercato | CV comparison, ranking |
| Match score | The share of a job's skill weight that the active CV covers, shown as a %, or "—" when the job has too little skill data. | ADR 0020 | Corrispondenza | relevance, fit (for this score) |
| Skill weight | Importance weight × category factor, precomputed per job skill. | `job_skill.weight` | | priority |
| Scoring version | The version of the scoring config (weights, factors, thresholds) that a job's weights were computed with. | `job.scoring_version` | | |
| Pool | The requisitions a market-fit score or a 90-day insight is computed over: one role, first seen in the last 90 days, open or closed, past `pending`, in one scope. ADR 0020, counted in requisitions per ADR 0025. | `pool_size` metric | Campione | corpus, dataset |
| Skill demand | A skill's importance-weighted share of a pool, times its category factor. | `skill_demand` metric | Richiesta di mercato | popularity |
| Skill gap | A top-30 demanded skill that the CV lacks, ranked by demand. | | Competenze mancanti | weakness |

## Users and access

| Term | Definition | Code | IT UI label | Avoid |
|---|---|---|---|---|
| Owner | The app's single admin: the portfolio author. | `user.role = 'admin'` | Proprietario | admin (in UI), superuser |
| Guest | An invited recruiter or interviewer. Has every non-admin feature on their own data, within guest AI caps. ADR 0021. | `user.role = 'user'` | Ospite | demo user, viewer |
| Member | An invited user who uses the app for real. Same capabilities as a guest, with higher AI caps and exempt from guest lifetime rules. ADR 0021. | `user.role = 'member'` | Membro | friend, power user, premium |
| Sandbox | A guest's own isolated account data, seeded with the demo persona at signup. Not a separate concept in the schema. ADR 0023. | | Sandbox | tenant, workspace |
| Demo persona | The fictional candidate whose CVs (EN plus an IT clone), saved jobs and applications are seeded into every new guest's sandbox. Never the owner's real CV. ADR 0023. | seed fixture | | demo user, sample profile |
| Seed | The versioned fixture plus the `seedSandbox` function that writes the demo persona into an account. Also used by the preview seed script and tests. Jobs are picked when it runs, never fixed IDs. | `seedSandbox` | | template data, mock data (for this) |
| Seed version | The version of the seed an account received; bumped when the fixture changes. Null = never seeded. | `user.sandbox_seed_version` | | |
| Reset sandbox | A guest's action that deletes their own CVs, imports and applications and reseeds with the latest seed. Keeps auth rows and the AI ledger. Five a day at most. Not the same as **Load demo data**, which fills an empty sandbox and never deletes. | `core/sandbox`, capability `sandbox:reset` | Reimposta sandbox | restore, wipe |
| Last active | When a user last made a signed-in request, recorded at most once a day; drives guest expiry and the user list. | `user.last_active_at` | Ultima attività | last login, last seen |
| Guest expiry | Hard deletion of a guest account 30 days after its last activity, plus a day because that is recorded once a day. Members and the owner are exempt; banned guests are not. | `expireGuests`, in the housekeeping step | | cleanup, retention job |
| Housekeeping step | The isolated step at the end of the daily ingest run that deletes expired guests. | ingest Workflow | | cron job, janitor |
| Purge user | The one deletion path for an account: the user row with cascade, rows without a foreign key, then R2 objects (from issue 4.4). Used by self-delete, owner delete and guest expiry. Different from purging a source. | `purgeUser` | | wipe, erase |
| Welcome note | The dismissible first-visit sheet on Search for guests. No tour. | `user.welcome_dismissed_at` | Benvenuto | tour, onboarding wizard |
| Invite | Permission to create an account, redeemed with a code. Open by default, single use, expires in 7 days by default; never grants owner. ADR 0021. | `invite` | Invito | referral, token |
| Invite code | The secret shown once to the invitee: 20 Crockford base32 characters (100 bits). Only its SHA-256 hash is stored. | `code_hash` | Codice invito | password, token |
| Redemption | One use of an invite by a new user. Outlives the user, without their ID. | `invite_redemption` | | activation |
| Invite link | The copyable URL that carries an invite code in its fragment (`/invite#<code>`), so the code never reaches the server's logs. | invite route | Link di invito | magic link |
| Invite status | Derived state of an invite: active, used up, expired or revoked. | derived from the redemptions, `expires_at`, `revoked_at` | Attivo · Esaurito · Scaduto · Revocato | |
| Revoke | Stopping an invite from being redeemed again. Doesn't affect accounts already created. | `invite.revoked_at` | Revoca | cancel, delete (for invites) |
| Invite ticket | The short-lived signed cookie set after a valid code check, read when the account is created. | cookie | | session, token |
| Claim | Taking one use of an invite with a single conditional insert just before the account is created; released if creation fails, and void after 10 minutes without a user. | `invite_redemption.claimed_at` | | reserve, consume |
| Settle (a sign-up) | Clearing up after a sign-up, however it ended: a user without a way to sign in is removed, and a claim without a user is released. | `visitor.settle()` | | reconcile, clean up |
| Capability | A named permission (e.g. `invite:create`) granted to a role in the one capability map in code. Checked in every Server Function and data-access call. | capability map | | permission (in code), right, scope |
| Capability map | The single static mapping from role to capabilities. | `core/access` (`createAccessControl`) | | ACL, policy file |
| Ban | The owner cutting off a user: all sessions revoked, sign-in refused. | `user.banned` | | block, suspend, disable |
| Reset link | A one-time, 1-hour password reset URL that the owner generates and passes on by hand. | Better Auth verification token | Link di reimpostazione | |
| Fresh session | A session signed in within the last 15 minutes, required for destructive owner actions, and for deleting one's own account or changing its ways in (GitHub, a first password). | | | re-auth |
| Owner bootstrap | The one-off script that creates the owner account in an environment. The only way an owner can exist. | `db:bootstrap-owner` | | setup wizard, first-user admin |
| Guest pool | The shared monthly AI budget for all guests together. | `app_setting` | | quota |
| Provider override | A user's personal choice of AI provider for their own calls, over the owner's default. Set from Account or the provider chip on any AI result. Null = follow the default. ADR 0027. | `user_pref.ai_provider_override` | Fornitore AI | |
| User preferences | The 1:1 per-user row for app preferences: active CV and the shared Remote/Italy scope toggles (both on by default). Owned by `core/account`. ADR 0026. | `user_pref` | Preferenze | settings (in code), profile |
| Display setting | The language or the theme of the interface, kept in a cookie per browser, signed out too. Not part of the user preferences. ADR 0008. | cookies `locale`, `theme` | Lingua, Tema | user preference |
| Invite language | The language the owner picks for an invite; it opens the invite page and, through the locale at sign-up, picks the guest's active demo CV. | `invite.lang` | Lingua dell'invito | |
| Data export | The user's on-demand GDPR export: a ZIP of a domain-shaped `export.json` (slugs, ISO times), the JSON Schema of its CV content and, from issue 4.4, the R2 originals. Each module writes its own section. ADR 0026. | `core/account.exportData()` | Scarica i miei dati | dump, backup |
| Data sources page | The read-only page, open to every signed-in user and reached from Account, showing each source, its attribution and its last run. | route | Fonti dati | status page, admin (for this page) |

## Insights

Decided in [ADR 0025](docs/adr/0025-market-insights-catalogue-and-aggregation.md).

| Term | Definition | Code | IT UI label | Avoid |
|---|---|---|---|---|
| Market insights | The role-first page of aggregate trends built from postings, closed ones included. Visible to every role. | `core/insights` | Tendenze di mercato | analytics, stats page |
| Market stat | One precomputed value of a metric for a day, scope and role, optionally with a skill or bucket. | `market_stat` | | snapshot row, KPI |
| Metric | What a market stat measures, from the fixed catalogue in ADR 0025 (e.g. `new_jobs`, `skill_demand`). | `market_stat.metric` | | measure, KPI |
| Bucket | The breakdown value of a categorical metric: a seniority value or a source key; empty otherwise. | `market_stat.bucket` | | category, dimension |
| Metric version | The definition version a market stat was computed with. A bump recomputes the last 90 days and marks a break in trends. | `market_stat.version` | | |
| Market day | The record of one aggregated day: when it completed, which sources were degraded, which metric versions it used. Readers show only completed days. | `market_day` | Dati al | run, snapshot |
| Sample size | The number of requisitions (or salaries, or closes) a market stat was computed from. Always shown. | `sample_size` | Campione (n) | count |
| Requisition | One employer's opening counted once, however many cities it is posted in: jobs sharing company + title. The counting unit of every insight. | `job.requisition_key` | | vacancy, position (for this) |
| Requisition key | Normalized company + normalized title: the fingerprint without the location bucket. | `job.requisition_key` | | fingerprint |
| All tech roles | The aggregate over every role, stored as `role_id = 0`. | `role_id = 0` | Tutti i ruoli tech | overall, global (for this) |
| Salary market | The two salary groups that replace scope for salary metrics: Italy-based, and remote open to Italy. No Global salary band. | `scope` = `italy_based` \| `remote_italy` | In Italia · Da remoto, aperto all'Italia | Italy salary (for both) |
| Salary origin | Whether a posting's salary came from a structured field or the description parser. | `posting.salary_origin` | | |
| Salary parser | The pure, versioned EN/IT function that reads a salary from description text during normalization. | `salary_parser_version` | | regex step |
| Salaries quoted | The number of requisitions whose salary fed a salary percentile. | `sample_size` of `salary_p*` | Retribuzioni indicate | |
| Backlog | Postings created in their source's first successful run. They have no true start date, so they are left out of new jobs and time-to-close. | `posting.is_backlog` | | |
| Employer close | A close caused by the employer: a Himalayas 410, Jobicy `closed` before expiry, or absence from a full ATS board. Expiry, stale and window closes don't count. | `close_reason` + rule | | |
| Time-to-close | The median days from first seen to an employer close. | `time_to_close_p50` | Giorni alla chiusura da parte dell'azienda | time-to-hire |
| As-of day | The day an aggregation computes for, from `first_seen_at` and `closed_at` as they stood then. Used for the daily run, recomputes, catch-up and fixtures. | `aggregate(day)` | | |
| Aggregation step | The isolated daily Workflow step after the dictionary step that writes a day's market stats, one batch per metric × scope. | `core/ingest` | | analytics job |
| Top-K cap | Only the top 50 skills by demand per role × scope are stored. | aggregation rule | | |
| Downsampling | Keeping daily market stats for 90 days, then only each ISO week's Monday. | weekly step | | archiving, pruning |
| Threshold | The minimum sample below which the reader withholds a value and returns `insufficient`; one config shared by insights and market-fit. | `core/scoring` config | Campione insufficiente | cutoff |
| Source mix | The share of a scope's pool coming from each source, shown as a footnote for honesty. | `source_share` | Provenienza dei dati | |
| Closed retention | How long a source's closed postings are kept (Himalayas: 100 days from first seen; others: unlimited). | adapter `closedRetentionDays` | | pruning (for this) |

## Ops and AI

| Term | Definition | Code | IT UI label | Avoid |
|---|---|---|---|---|
| App setting | An owner-editable runtime setting (AI provider, budgets, config versions). | `app_setting` | | config (for runtime values), flag |
| AI usage ledger | Rows reserving and settling the cost of every AI call. The only spend check made before a call. | `ai_usage` | | billing, log |
| Reservation | A ledger row created with an estimated cost before a call, settled to the actual cost afterwards. | `status = 'reserved'` | | hold |
| Daily extraction budget | The daily cap on skill-extraction spend, inside the overall AI cap. | `app_setting` | | quota |
| Provider switch | The owner's runtime default between OpenAI and Claude; users may override it for their own calls (provider override). System tasks always follow it. It never changes where data is processed (both US, ADR 0027). | `app_setting.ai_default_provider` | Fornitore AI | model toggle |
| AI price | Per-model token prices used by the ledger, with an effective date. | `ai_price` | | rate card |
| AI feature | One of the six user-started AI actions: import, suggest skills, improve entry, translate, market review, tailor for a job. Each has its own prompt file, version, tier and `task` name. ADR 0027. | `cv.import`, `cv.suggest_skills`, `cv.improve_entry`, `cv.translate`, `cv.market_review`, `cv.tailor_job` | Funzioni AI | AI tool, assistant, copilot |
| Task | The name of an AI call kind, recorded on every ledger row and on `ai_result`. Dotted for user features, as listed under AI feature. | `ai_usage.task` | | job, action |
| Tier | Which model class a task uses: **cheap** (Haiku 5.5 / gpt-6-luna) or **default** (Sonnet 5.6 / gpt-6.2-sol), plus the Claude **retry model** (Sonnet 5.5). Fixed in code, not a setting. | tier table in `core/ai` | | model level, plan |
| Proposal | One item-level change the AI suggests to a CV (replace a field, add or remove a highlight), pointing at an entry `id`, with evidence and a reason. Never applied until the user accepts it. | `Proposal` | Suggerimento | rewrite, edit (for unaccepted ones) |
| Accept / dismiss | The user's per-proposal answer. Accepting is an ordinary edit (saved at once, undone from its receipt); dismissing hides it for good from that result. | `Proposal.state` (`open` \| `accepted` \| `dismissed`) | Accetta / Ignora | apply all, reject |
| Receipt | The one-line trace an answered proposal leaves in its panel ("✓ Accepted · … · Undo"), kept until the panel closes. | UI only | | toast, history |
| Accept section | Translate's only bulk answer: takes every translated line of one section (headline and profile, experience, projects, education). | | Accetta sezione | accept all |
| Grounding check | The pure post-check that withholds a proposal adding facts (numbers, dates, names, skills, URLs) not in its source, in the wrong language, or with a URL in its reason. | `checkGrounding` | | validation (for this), filter |
| Withheld | A proposal the grounding check removed. Only the count is shown ("1 suggestion withheld") and logged. | `ai_result.withheld_count` | Nascosto | rejected, filtered |
| Evidence | The verbatim quote from the source a proposal or skill suggestion rests on; must be found in the source. | `Proposal.evidence` | Fonte | citation |
| AI result | A cached, validated AI output for one CV and input, with its proposals' state. A hit costs nothing, and CV edits don't hide it; Regenerate makes a new call. Deleted with the CV, the account, or after 30 days. | `ai_result` | | cache entry, response log |
| Result target | What an AI result is about, so a revisit can find it: an entry id, `basics`, a job id, a scope, or null for the whole CV. | `ai_result.target` | | subject |
| Regenerate | A new paid AI call that bypasses and replaces the cached AI result. | `ai.regenerate` | Rigenera | retry (for this), refresh |
| Retry model | The model the single automatic retry uses after invalid output: Sonnet 5.5 for Claude, the same model otherwise. Never the other provider. | tier table | | fallback model |
| Input allow-list | The fields a task may send, built by its `buildInput`. Never contact fields; email/phone/URLs in free text become placeholders. | `buildInput` | | payload, context |
| Redaction placeholder | A token (`[EMAIL_1]`, `[PHONE_1]`, `[URL_1]`) that replaces a contact detail before a call and is filled back in code. | | | mask |
| AI disclosure | The one-line note at each AI entry point naming the provider that will receive the text, linking to the privacy page. | | Informativa AI | warning |
| First-use AI notice | The one-time summary of AI processing shown on a user's first AI call, dismissed with "Got it". A notice, not consent. | `user_pref.ai_notice_seen_at` | | consent, opt-in |
| Market-grounded review | The AI review of a CV against its target role's demand: code computes gaps and shares from `market_stat`, the model writes a verdict and up to 6 points grounded in them. | `cv.market_review` | Confronto con il mercato | strong-candidate comparison, benchmark |
| Review point | One line of the market review: a strength, an unproven skill or a gap, with advice. Changes nothing, so it has no Accept. | `kind` (`strength` \| `gap` \| `unproven`) | Punto | suggestion, proposal |
| Tailor for a job | Proposals that foreground what one job asks for and the CV already shows, applied to a copy by default. Missing skills appear only as gaps. | `cv.tailor_job`, `cv.tailorCopy` | Adatta a questo annuncio | optimise, keyword-stuff |
| Sample CV | A fictional PDF (EN and IT) in `core/sandbox` that guests can import with one click to try the real import pipeline. Not seeded. | `core/sandbox` | CV di esempio | demo upload |
| Eval gateway | The third AI Gateway (beside production and preview), $5/month, used only by `pnpm ai:eval` on the default tier. | | | |

## Code structure

Decided in [ADR 0022](docs/adr/0022-module-boundaries-and-folder-layout.md). Internal terms only.

| Term | Definition | Code | IT UI label | Avoid |
|---|---|---|---|---|
| Core | The shared package holding every business rule and its queries, in feature modules. | `packages/core`, `createCore(deps)` | | domain layer, services, lib |
| Feature module | One folder in `core` (e.g. `jobs`, `cv`, `ai`) whose `index.ts` is its interface; logic and queries live together. | `core/<module>` | | service, repository |
| Actor | The verified session a request acts as: user ID, role, 2FA passed, sign-in time. | `Actor`, `getActor()` | | principal, current user (in code), ctx.user |
| Facade | The actor-scoped object `core.as(actor)` returns; every method checks a capability and scopes queries to the actor's user ID. | `core.as(actor)` | | DAL object, client |
| System context | The ingest-only entry to `core`, for work no user performs. | `core.system()` | | admin mode, root |
| Visitor | The entry to `core` for someone without an account: checking a code, claiming a use, settling the sign-up, giving a new guest the demo data. | `core.visitor()` | | anonymous actor |
| Deps | The record of injected dependencies: D1, R2, rate limiter, AI model resolver, clock, ID generator. | `Deps` | | container, ctx |
| Import route | One of the two route handlers (upload, read) CV import uses instead of Actions, with the same checks plus a same-origin check. ADR 0028. | `defineRoute` | | API endpoint |
| Action | A Server Function built with `defineAction`: actor, capability, fresh-session and input checks before the handler. | `defineAction` | | endpoint, handler (for these) |
| Result | The return shape for expected domain failures: success with a value, or failure with a `code`. | `Result<T, E>` | | Either, outcome |
| Owner module | The one feature module allowed to read and write a given user-owned table (e.g. `cv` owns `cv_snapshot`). Others go through its interface or its statement builders. ADR 0026. | module map | | |
| Statement builder | An internal `core` function that returns D1 statements instead of running them, so another module can include them in its own atomic `db.batch()`. | e.g. `cv.snapshotStatements` | | helper, repository |


## Testing and delivery

Decided in [ADR 0024](docs/adr/0024-testing-strategy.md). Internal terms only.

| Term | Definition | Code | IT UI label | Avoid |
|---|---|---|---|---|
| Test tier | Where a test runs: **workerd** (`*.test.ts` in `core`/`db`/`ingest`, real Miniflare bindings), **component** (`*.test.tsx`, Vitest browser mode), **node** (thin `web/src/server` code) or **journey** (Playwright). | Vitest projects, `apps/web/e2e` | | layer, level |
| Factory | A test helper that creates one row or object graph with unique IDs, through `core.system()` or `db` helpers. Tests build their own data with factories and never `reset()`. | `makeUser`, `makeJob`, … in `@jobdash/core/testing` | | fixture (for these), builder |
| Fixture catalog | The deterministic, generated set of fictional companies, postings and jobs (with skills and FTS rows) used by `db:seed`, sandbox scenarios and the latency benchmark. | `buildFixtureCatalog({ count, seed, now })` | | mock jobs, sample data |
| Recorded fixture | A source's real response, saved next to its adapter (re-recorded from the raw R2 archive) and replayed through MSW. | `adapters/<key>/fixtures/` | | stub, canned response |
| Sandbox scenario | A named test setup for the seed: **rich** (≥6 qualifying jobs) or **sparse** (fewer, topped up with external applications). | test helper | | |
| Isolation case | One entry in the type-exhaustive map proving that a facade method, called as another user, never returns or changes the first user's rows. | `satisfies Record<keyof UserFacades, IsolationCase>` | | tenancy test |
| Journey | A Playwright spec walking one user path end to end on the built app, run in EN and IT with axe and the CSP check. | `apps/web/e2e/*.spec.ts` | | e2e scenario, flow test |
| Hermetic suite | The full journey suite on the locally built app (`opennextjs-cloudflare preview` + `wrangler dev` ingest), with local D1/R2, intercepted sources and mock AI. A merge gate. | `pnpm e2e` | | local e2e |
| Smoke suite | The ~5 journeys run against the deployed preview (Access service token) or, read-only, against production after deploy. | `pnpm e2e:smoke` | | sanity tests |
| Eval | A measurement of output quality (precision/recall) against a labelled set, kept apart from tests. Its CI form is a ratchet against a committed baseline. | `pnpm skills:eval`, `baseline.json` | | test (for this) |
| Worker Preview | A per-PR deployment of `web` made with `wrangler preview`, with its own bindings and URL, behind Access. Replaces Version URLs. | `wrangler preview --env preview --name pr-<n>` | | version URL, staging |
