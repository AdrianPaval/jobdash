Type: grilling
Status: resolved
Assignee: owner (wayfinder session 2026-12-24)
Blocked by:
Map: ../map.md

# Decide the application tracker

## Question

What happens to an application after the job is saved: which states can it be in, what can the user record along the way, and what must the Applications page answer?

**Already settled:**
- One `application` table covers saved jobs, sent applications and external ones ([ADR 0018](../../adr/0018-core-data-model.md)). Its states are provisional: saved → applied → interviewing → offer, or rejected / withdrawn.
- Marking an application as sent freezes a deduplicated CV snapshot ([ADR 0026](../../adr/0026-cv-content-schema-cloning-and-active-cv.md)), shown on its own page ([Prototype the CV builder](27-prototype-cv-builder.md)).
- "Apply next" is the saved jobs, ordered by hand, with a one-shot re-sort ([Prototype the dashboard and job search UX](10-dashboard-search-ux.md)).
- Tailor for a job makes a copy of the CV, so the CV sent may not be the active one ([ADR 0027](../../adr/0027-ai-feature-catalogue-and-guardrails.md)).
- The page inherits the postmark and tracking-strip vocabulary ([Decide the visual design system](15-visual-design-system.md)).
- Closed jobs stay visible to users who applied ([ADR 0016](../../adr/0016-daily-ingestion-sync-design.md)).

**To decide:**
- **States:** the final set, the allowed moves between them (backwards too), and whether each move is dated and kept as a history.
- **Marking as sent:** where it starts (the job panel, Apply next, the editor), and which CV it proposes: the active one, or the copy tailored for that job. Does a tailored copy remember its job?
- **Undo:** what happens to the snapshot when "sent" was a mistake.
- **What the user can record:** notes, interview dates, contacts, a follow-up date. Which are worth having, and whether notes about other people raise a GDPR question.
- **External applications:** which fields are needed, and whether they take part in Apply next.
- **When the job closes** while the application is open: what the user sees.
- **The page:** which questions it answers first, and its default order and filters. Its look is a later prototype.
- **Limits, deletion and export,** and what the guest sandbox seeds.

Use the `grilling` skill; keep GLOSSARY.md in step by hand. Output: an ADR (amending 0018), and a prototype ticket for the Applications page.

## Answer

Resolved 2026-12-24 by grilling with the owner, who accepted every recommendation (12 questions, asked one at a time). Full record: [ADR 0029](../../adr/0029-application-tracker.md).

- **States:** saved, applied, interviewing, offer, rejected, withdrawn. `saved → withdrawn` is gone; `accepted` and `no_reply` were considered and left out.
- **Moves:** any move between the five sent states. Each one is a dated, editable row in the new `application_event`. Removing the latest event undoes a misclick.
- **Mark as sent:** from an Apply next row, the job panel or the application's page. The dialog proposes the copy tailored for that job (`cv.tailored_for_job_id`), then the active CV, then "No CV recorded".
- **Undo:** "Not sent after all" while `applied` is the only event. It releases the snapshot and returns the job to its old place in Apply next. "Change the CV sent" swaps the snapshot.
- **Recorded by the user:** one notes field and one next step (a date and a label). No contacts, for GDPR and for size.
- **External applications:** title and company required, link optional. They take part in Apply next, without a match.
- **When a job closes:** "No longer listed", never a change of state. Closed saved jobs leave the queue for a group of their own.
- **The page:** sent applications only, in two views (Active, Finished) with a fixed order, and "No reply" from 21 days. No filters, board or charts.
- **Limits:** 100 / 1,000 / 1,000 applications. Hard delete after a confirmation. Exported in the existing JSON.
- **Sandbox:** one real job freshly sent, plus three applications at fictional companies, so the demo never shows a real company rejecting anyone.
- **Phase 0 check added:** the batch that sends a job never saved.

**Settled while writing up, not asked:**
- `external_closed_on`: without it, a closed saved job would jump back into the queue once its postings are purged (Himalayas after 100 days).
- `cv_recorded_at`: snapshots are shared, so their own date can belong to an earlier application.
- The "No longer listed" group ships with Apply next in P1, not P3, because jobs close every day.
- The "rich" sandbox scenario now needs 6 qualifying jobs, not 5.
