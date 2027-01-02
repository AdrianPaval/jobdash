# 0029. Application tracker: six states with a dated history, one snapshot per sent application, notes and one next step

- Status: Accepted, pending verification in later build tickets
- Date: 2026-12-24
- Amends: [0018](0018-core-data-model.md) (`application` finished, new `application_event`, `cv.tailored_for_job_id`), [0019](0019-additional-job-sources.md) and [0025](0025-market-insights-catalogue-and-aggregation.md) (what a purged job leaves behind), [0023](0023-recruiter-sandbox-and-guest-lifetime.md) (seeded applications), [0024](0024-testing-strategy.md) (the "rich" scenario), [0026](0026-cv-content-schema-cloning-and-active-cv.md) (proposed CV, changing the CV sent), [0027](0027-ai-feature-catalogue-and-guardrails.md) (a tailored copy remembers its job)

## Context

[0018](0018-core-data-model.md) made saved jobs, sent applications and external ones rows of one `application` table, with provisional states. [0026](0026-cv-content-schema-cloning-and-active-cv.md) freezes a deduplicated CV snapshot when an application is sent, and left re-sending and changing the CV to this record. [0027](0027-ai-feature-catalogue-and-guardrails.md) tailors a **copy** of the CV, so the CV sent is often not the active one. [0016](0016-daily-ingestion-sync-design.md) keeps closed jobs visible to users who saved or applied to them, and often infers closing from a posting's absence. [0023](0023-recruiter-sandbox-and-guest-lifetime.md) seeds applications for guests from P3. There is no email service, so nothing here can send a reminder.

On notes about other people, the GDPR exempts processing "by a natural person in the course of a purely personal or household activity" (Art. 2(2)(c)), but Recital 18 keeps it applicable to those "which provide the means for processing personal data" for such activities. A user's own notes about their job search most likely fall under the exemption; the app that hosts them does not. (Read on gdpr-info.eu on 2026-12-24, because EUR-Lex returned an empty page. This is a design reading, not legal advice.)

Decided in [Decide the application tracker](../planning/issues/32-application-tracker.md). Amended the same day by [Prototype the Applications page](../planning/issues/33-prototype-applications-page.md): one `editHistory` call, what each Undo covers, and the page of a saved job.

## Decision

### States

| Status | Means | IT label |
|---|---|---|
| `saved` | In Apply next, not sent | Salvata |
| `applied` | Sent, waiting | Inviata |
| `interviewing` | Any contact beyond "received", through all rounds | Colloqui |
| `offer` | They made an offer. An accepted offer stays here | Offerta ricevuta |
| `rejected` | They said no | Rifiutata |
| `withdrawn` | The user pulled out after sending, or declined the offer | Ritirata |

- The five states after `saved` are the **sent states**. `applied`, `interviewing` and `offer` are **active**; `rejected` and `withdrawn` are **finished**.
- `saved → withdrawn` is gone. Nothing was sent, so losing interest is an unsave, which deletes the row.

### Moves

```mermaid
stateDiagram-v2
  direction LR
  state "Sent states (any move between them)" as Sent {
    applied
    interviewing
    offer
    rejected
    withdrawn
  }
  [*] --> saved: Save, or add by hand
  [*] --> applied: Mark as sent without saving
  saved --> applied: Mark as sent
  applied --> saved: Not sent after all (sole event only)
  saved --> [*]: Unsave
  Sent --> [*]: Delete
```

- `saved → applied` is the only way out of `saved`, because it freezes the CV.
- **Between the sent states every move is allowed, backwards too.** The page offers the likely next step first, which is display, not a rule. A move to the current state is refused.

### History: `application_event`

- **One row per move**, holding the state reached and the calendar day it happened. The first event is always `applied`; saving writes none.
- **The day defaults to today and stays editable** for every event. It can't be before the previous event or after the next one, and it can't be in the future.
  - The client sends the user's own calendar day. The server accepts up to tomorrow in UTC, so time zones ahead of UTC work without storing one.
- **It records what happened, not what was clicked.** Removing the latest event returns the application to its previous state and leaves no trace. Only the latest can be removed.
- **Edits are saved together.** "Edit history" sends the days and how many of the latest moves to drop, as one `editHistory` batch. Several moves can go in one save, always from the end, and the first `applied` never does.
- `application.status` and `status_since` copy the latest event, written in the same `db.batch()`. Each batch is conditional on the **whole history** the user was looking at, so a stale tab changes nothing. (2026-12-24 said "on the status". That isn't enough, because a state can come back: see the check in [#29](https://github.com/AdrianPaval/jobdash/issues/29) below.)

### Marking as sent

- **Starts from three places,** all opening one dialog: an Apply next row, the job detail panel (also for a job never saved) and the application's own page.
- **The dialog:** the CV, the date sent, Confirm. It works on phone.
- **The CV it proposes, in order:**
  1. the newest CV with `tailored_for_job_id` = this job, labelled "Tailored for this job" (from P4c);
  2. the active CV;
  3. "No CV recorded".
- **"No CV recorded" is a real choice.** `cv_snapshot_id` stays null and "View sent CV" doesn't appear.
- A CV that needs repair is listed but disabled, with the reason.
- After Confirm the job leaves Apply next, and a toast offers Undo.
- **"The application's own page"** means the page of a saved job. It exists for a job that went back to saved, or that has notes or a next step, and is opened from Apply next.

### A tailored copy remembers its job

- `cv.tailored_for_job_id` is set only when "Tailor a CV for this job" **creates a copy**. Tailoring an existing CV in place, at the cap or from the editor, doesn't set it. Cloning doesn't copy it.
- The editor header shows "Tailored for <title> · <company>", linking back to the job.

### Undoing "sent", and changing the CV

- **"Not sent after all"** (and the toast's Undo) is offered while `applied` is the only event. One batch deletes the event, sets `saved` and releases the snapshot, which is deleted only if no other application uses it (0026).
- **`sort_order` stays on the row while it's sent,** so the job returns to its old place in Apply next. One that was never saved goes to the end. Notes and next step stay.
- **"Change the CV sent"** swaps the snapshot, to or from "No CV recorded" included, without touching the dates or the state. It freezes the new CV as it is now, because no older versions exist.
- An application has one snapshot at a time.
- **What the toast's Undo covers:**
  - Mark as sent (`undoSent`).
  - A move: `undoMove` removes the event and puts back the next step that a move to a finished state had cleared. This holds only for the toast; removing the move later in Edit history doesn't bring it back.
  - Next step done, and Re-sort by match: the client sends the old value again.
  - Unsave without a confirmation: the row is created again with its old `sort_order`.
  - **No Undo** for "Not sent after all" and "Change the CV sent", which may already have deleted the snapshot, nor for Edit history, which has Cancel, nor for anything confirmed in an alertdialog.
- "View sent CV" therefore says **"The content is as it was when you recorded it, on 20 December 2026"**, using the application's `cv_recorded_at`. The snapshot's own `created_at` won't do: a shared snapshot may have been frozen for an earlier application. The old wording ("on the day you sent it") was false for a backdated or changed one.

### What the user records

- **Notes:** one plain-text field, at most 5,000 characters, autosaved. Never sent to AI, never linkified.
- **Next step:** one date plus an optional label of at most 80 characters ("Technical interview, 15:00"). It covers both interview and follow-up dates. "Done" clears it, a new one replaces it, and a move to a finished state clears it (removing that event doesn't bring it back). No reminders, no calendar sync.
- **No contacts,** and no separate interview records.
- **GDPR handling:**
  - a hint under the notes (copy below);
  - a line on `/privacy`: notes are visible only to their author and are deleted with the application or the account;
  - notes are part of the author's own export.

### External applications

- **Fields:** title (required, ≤ 200), company (**required**, ≤ 200), link (optional, `http(s)`). All stay editable.
- Everything else (history, notes, next step, CV sent, undo) works as for any application.
- **They take part in Apply next,** marked "External", with "—" for match and no chips. "Re-sort by match" puts every "—" row after the scored ones, in their current order.
- **One "Add a job by hand" dialog.** From Apply next it creates a `saved` application, from Applications a sent one, with the CV and date fields.
- **A purged job becomes external** (0019, 0025): title, company and link are copied. `external_closed_on` also takes the day the job closed, if it had. Without it, a closed saved job would jump back into the Apply next queue once its postings were purged.

### When a job closes

- **Closing never changes an application.** The "No longer listed" mark is derived from `job.closed_at`, or `external_closed_on` for a purged job.
- **Sent and active:** the row shows "No longer listed since 12 Dec". The application's page adds that this doesn't mean a rejection. Finished applications show the mark on their own page only.
- **Saved:** the job leaves the numbered queue for a "No longer listed" group under it, with "Mark as sent" and "Remove". It isn't in the nav count. `sort_order` is kept, so a reopened job returns to its place.
- The description still goes 90 days after closing (0016). It is not copied into the application.

### The Applications page

It answers, in order: what's coming up or overdue, who has gone quiet, how the finished ones ended. It lists **sent applications only**; saved ones live in Apply next.

| View | States | Order |
|---|---|---|
| **Active** (default) | `applied`, `interviewing`, `offer` | with a next step first, earliest date first; then the rest by `status_since`, oldest first |
| **Finished** | `rejected`, `withdrawn` | `status_since`, newest first |

- Both views show their count. No state filters, search box or sortable columns.
- **Each row:** title and company, state, days since the latest event, the next step with an "Overdue" mark, "No longer listed", "External".
- **"No reply for n days"** replaces the days figure on an application still in `applied` 21 days after `status_since`. The 21 is a constant in `core/applications`.
- Day counts, "Overdue" and "No reply" are computed against the user's own calendar day. The order needs no "today", so the server renders it directly.
- **On Search,** a job with a sent application shows its state and a link to the application instead of the Save button.
- **The posting's text** is on the application's page, because closed jobs aren't in Search.
- The page's look is decided in [Prototype the Applications page](../planning/issues/33-prototype-applications-page.md).

### Limits, deletion, export

| | Guest | Member | Owner |
|---|---|---|---|
| Applications, saved included (`app_setting`) | 100 | 1,000 | 1,000 |

- The cap is enforced inside the insert, as for CVs (0026). An application takes at most 50 events.
- **Unsave** deletes at once, unless there are notes or a next step; then it asks first.
- **Deleting a sent application** always asks. It is a hard delete: events cascade and the snapshot is released in the same batch. Search then treats the job as never saved.
- **Nothing expires on its own.** Guest accounts still go after 30 days of inactivity (0023).
- **Export:** `applications[]` in the existing ZIP, with title, company and link written out, state, `history[]`, notes, next step and a reference into `cvSnapshots[]`. No CSV.

### Sandbox seed

Replaces 0023's "jobs ranked 6–8 become applications". Outcomes are never invented at real companies, and older dates sit only on fictional jobs.

| # | Job | State |
|---|---|---|
| 1 | the catalog job ranked 6th by match (skipped if there is none) | `applied` yesterday, or today if we first saw the job today |
| 2 | external, fictional company | `applied` 24 days ago; next step "Follow up with HR", due yesterday |
| 3 | external, fictional company | `applied` 16 days ago, `interviewing` for 6; next step "Technical interview, 15:00" in 3 days; a note |
| 4 | external, fictional company | `applied` 30 days ago, `rejected` 12 days ago |

All four have a snapshot: three of the EN CV, sharing one row, and one of the IT clone. The 5 saved jobs are unchanged.

### Data model

**`application`** (finished):
`id` text, `user_id` (cascade), `job_id` null, `external_title` null, `external_company` null, `external_url` null, `external_closed_on` null, `status` (CHECK, six values), `status_since` null, `cv_snapshot_id` null, `cv_recorded_at` null, `notes` null, `next_step_on` null, `next_step_label` null, `sort_order` null, `created_at`, `updated_at`.
- CHECK: `job_id` is set, or both `external_title` and `external_company` are.
- CHECK: `next_step_label` needs `next_step_on`.
- `status_since` is null only while `saved`.
- `cv_recorded_at` is set and cleared together with `cv_snapshot_id`.
- `applied_at` is dropped: the sent date is the day of the first `applied` event.
- Unique `(user_id, job_id)` and index `(user_id, status, sort_order)` stay. Apply next orders by `sort_order`, nulls last, then `created_at`.

**`application_event`** (new, owned by `core/applications`):
`id` text, `application_id` (cascade), `user_id` (cascade), `status` (CHECK, the five sent states), `happened_on` TEXT `YYYY-MM-DD`, `created_at`. Index `(application_id, created_at)`. The latest event is the one created last.

**`cv`** gains `tailored_for_job_id`, null, `ON DELETE SET NULL` (P4c).

### Module interface

- `core.as(actor).applications`: `applyNext`, `reorder`, `resortByMatch`, `save`, `unsave`, `addExternal`, `updateExternal`, `markSent`, `undoSent`, `changeSentCv`, `move`, `undoMove`, `editHistory`, `setNotes`, `setNextStep`, `delete`, `list(view)`, `get`.
- Snapshots are written only through `cv.snapshotStatements` and `cv.releaseSnapshotStatements` (0026).
- **Sending a job that was never saved** is one batch in this order: the capped application insert; the snapshot insert, which selects from that application; the update that links them; the event insert, which also selects from it. A refused cap then leaves no orphan snapshot.
- 0021's capability row "Apply next, applications, saved jobs (own)" covers all of it, for every role.

### Copy

| Where | EN | IT |
|---|---|---|
| Sent toast | Marked as sent. **Undo** | Segnata come inviata. **Annulla** |
| Undo, later | Not sent after all | In realtà non inviata |
| Quiet application | No reply for {n} days | Nessuna risposta da {n} giorni |
| Closed job | No longer listed since {date} | Non più pubblicato dal {date} |
| Closed job, application page | This doesn't mean you were turned down. Postings often come down while interviews go on. | Non significa che ti abbiano scartato. Spesso gli annunci vengono tolti mentre i colloqui continuano. |
| Description gone | The posting's text is no longer available. | Il testo dell'annuncio non è più disponibile. |
| Notes hint | Only you can see your notes. Keep what you write about other people to what you need. | Solo tu puoi vedere le note. Sulle altre persone scrivi solo ciò che ti serve. |
| Cap, guest | You can track up to 100 jobs in the demo. Remove one to add another. | Nella demo puoi seguire fino a 100 annunci. Rimuovine uno per aggiungerne un altro. |
| Unsave with notes | This also deletes your notes and next step for this job. | Verranno eliminati anche le note e il prossimo passo per questo annuncio. |
| Delete, sent | This deletes its history, notes and the copy of the CV you sent. | Verranno eliminati la cronologia, le note e la copia del CV inviato. |
| Moves | What happened next? | Cos'è successo dopo? |
| After a move | Moved to {state}, today. **Undo** | Ora è in "{state}", da oggi. **Annulla** |
| Change the CV | This replaces the copy you have now. Dates and state stay the same. | Sostituisce la copia attuale. Le date e lo stato restano uguali. |
| No longer listed group | These postings came down. If you already applied, mark them as sent; otherwise remove them. | Questi annunci sono stati tolti. Se hai già inviato la candidatura, segnali come inviati; altrimenti rimuovili. |
| No applications | When you've applied to a job, mark it as sent. It moves here from Apply next. | Quando ti candidi a un annuncio, segnalo come inviato: dalla lista "Da candidarsi" passa qui. |
| Sent CV page | The content is as it was when you recorded it, on {date}. | Il contenuto è quello del momento in cui l'hai registrato, il {date}. |

The other strings (buttons, field labels, date errors) are in the prototype's `app-i18n.js`, in both languages.

The delete copy drops "and the copy of the CV you sent" when no CV was recorded.

### Phasing

- **P1:** Apply next with saved jobs, its ordering, and its "No longer listed" group, because jobs close every day. The seed's external top-ups need the `external_*` columns.
- **P3:** everything else here.
- **P4c:** `cv.tailored_for_job_id`, the proposal order's first step and the editor's "Tailored for" line.

## Alternatives considered

- **`accepted` as a state.** Rejected: it happens once, then the tracker is no longer used.
- **`no_reply` as a state.** Rejected: it's the absence of an event, so the app derives it from dates.
- **A strict state machine.** Rejected: real processes go backwards and skip steps; it would only stop the user recording the truth.
- **A single `status_changed_at` column.** Rejected: cheaper, but the tracking strip loses its earlier dates with every move.
- **An audit log of clicks.** Rejected: it would keep misclicks as if they had happened.
- **"Mark as sent" in the CV editor, a "Did you apply?" prompt after Open posting, bulk sending.** Rejected: "sent" isn't a property of a CV; the app can't know, so it would nag; each send may use a different CV.
- **A contacts table.** Rejected: structured data about third parties, for little more than a note gives.
- **Separate interview and follow-up dates.** Rejected: two dates raise "which one counts?" in every sort.
- **Pasting a posting's text into an external application for a match %.** Rejected: a new AI feature with its own cap, disclosure and evals.
- **Linking an external application to a catalog job later.** Rejected: merging two histories for a rare case.
- **Copying the description into the application.** Rejected: it sidesteps the sources' retention rule.
- **Kanban board, response rates, state filters.** Rejected: a board hides dates and is poor on phone; the samples are too small to mean anything; two views cover a few dozen rows.

## Consequences

- **Tests** ([0024](0024-testing-strategy.md)):
  - workerd: send, undo and change CV with a shared and an unshared snapshot; the cap under parallel sends leaving no orphan; a stale-tab move or `editHistory` changing nothing; several moves dropped in one save; event date bounds; a purged closed job staying out of the queue; the isolation map covering `application_event`;
  - pure: the CV proposal order, "No reply" and "Overdue" around midnight, the Active order;
  - journey: save → mark as sent → view sent CV → undo.
- **P1's Apply next** ships its "…" menu with Open posting and Remove; "Mark as sent" joins in P3.
- The seed's date rules need the injected clock (0022).
- `/privacy` gains the notes line when the tracker ships (P3).
- **Built in [#12](https://github.com/AdrianPaval/jobdash/issues/12) (2026-12-28):** the table without the two snapshot columns (0018), `applyNext`, `reorder`, `resortByMatch`, `save`, `unsave`, and `saved`, which gives the nav count and each saved job's position in one read per request.
  - `reorder` takes the listed ids only. They share out the `sort_order` values they already hold, so a closed or sent job keeps its own. A re-sort's Undo is a `reorder` with the order from before.
  - The caps are constants in `core/applications/limits.ts`, until the owner has a page to change them (#13), like the CV caps (0026).
  - The Undo of an unsave may save a job that has closed since. A plain save may not.
  - Until "Mark as sent" exists, the "No longer listed" line reads "These postings came down. They return to their place if they are listed again." / "Questi annunci sono stati tolti. Se tornano online, riprendono il loro posto."
  - The dialog of an external row says that there is no other copy, which is true of a purged job too (2026-12-30, was "You added it by hand").
  - Every external row asks before it is removed, because nothing else has a copy of it.
- ~~**To verify in [#28](https://github.com/AdrianPaval/jobdash/issues/28):** the never-saved "Mark as sent" batch on D1~~ **Yes** (2027-01-02): a refused cap writes no application, snapshot or event, and an accepted one writes all three. Of ten sends at once with one place left, one goes in. The fallback isn't needed.
- **Built in [#28](https://github.com/AdrianPaval/jobdash/issues/28) (2027-01-02), first part:** `list` (what is going on), `get`, `markSent` and `undoSent`, in `core/applications/sent.ts`; `saved` also gives the jobs that were sent, for Search.
  - **The day sent:** the browser's own date field. It always gives the right day, but shows it in the browser's language, so 2 January can read 01/02/2027 on an Italian page. The day in words is under it for that reason.
  - **A never-saved job** that is undone goes to the end of Apply next, because it had no place there.
  - **Not there yet:** the Finished view, the next step, "No reply for n days", later moves and "Change the CV sent" ([#29](https://github.com/AdrianPaval/jobdash/issues/29)); adding a job by hand ([#30](https://github.com/AdrianPaval/jobdash/issues/30)). The list shows only the order it has: the ones waiting longest first.
  - The dialog suggests only the active CV. Without an active CV that can be read, it starts at "No CV recorded".
- **Second part (2027-01-02):** `sentCv` gives an application with its whole copy, for View sent CV at `/applications/[id]/cv`. The page is HTML, and the PDF code loads only when Download PDF is pressed.
- **Checked in [#29](https://github.com/AdrianPaval/jobdash/issues/29) (2027-01-02):** `editHistory` as one conditional batch works on D1, also with ten tabs at once and with 50 moves. Comparing only the status doesn't: after Interviewing, Offer, Interviewing, a tab from the first Interviewing still went through and removed moves. So the tab sends the history it showed. The batch deletes the events if they are still those, inserts the corrected ones only where none are left, and updates the application only if the new last event went in.
- **Built in [#29](https://github.com/AdrianPaval/jobdash/issues/29), first part (2027-01-02), without a migration:** `move`, `undoMove`, `editHistory` and `setNextStep` in `core/applications/moves.ts`, and `list(view)` with both counts.
  - A write from an old tab answers `changed`. The app says so and shows how the application stands now.
  - Edit history gives the events new IDs, so a toast's Undo from before it does nothing.
  - Edit history also clears the next step when it ends in a finished state.
  - The next step isn't compared: the last one saved wins. Undo brings back what was stored, not what the tab showed.
- **Second part (2027-01-02), without a migration:** `setNotes`, `changeSentCv` and `delete`; `get` also gives a saved job.
  - **A saved job's page** opens from every row of Apply next ("Notes and next step"), also when it has neither yet: otherwise a saved job could never get its first note. "Not sent after all" and the Undo of "Marked as sent" stay on the page, which is that page now.
  - **Unsave with notes or a next step:** the server refuses it until the user was asked, so a page from before they were written asks too, and so does Search.
  - **Notes:** the last ones saved win, as in the CV editor. Nothing that talks to an AI reads them. The line on `/privacy` waits for the launch.
- **Built in [#30](https://github.com/AdrianPaval/jobdash/issues/30), first part (2027-01-02), without a migration:** `addExternal` and `updateExternal`.
  - A job added as sent is one batch, the same as a job of ours that was never saved. Its Undo leaves it at the end of Apply next, so nothing that was typed is lost.
  - A link holds at most 2,000 characters.
  - A purged job can be edited like any other external one. The page says "This job isn't in Search, so it has no match score", which is true of both kinds.
- **Second part (2027-01-02):** the sandbox seed above. What it came to is in [0023](0023-recruiter-sandbox-and-guest-lifetime.md).
