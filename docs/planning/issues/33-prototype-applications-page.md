Type: prototype
Status: resolved
Assignee: owner (Claude session, 2026-12-24)
Blocked by: 32
Map: ../map.md

# Prototype the Applications page

## Question

How do the Applications page, an application's own page and the "Mark as sent" dialog look and behave in the "Raccomandata" world?

The answer should cover:
- **The list:** the Active and Finished views, what a row looks like, and how the tracking strip shows a dated history that can go backwards.
- **An application's page:** history, notes, next step, the job, and the way to "View sent CV". A page of its own, or a plane beside the list?
- **Postmark or strip:** DESIGN.md keeps the postmark for saved jobs only. What marks a sent one, in the list, on a Search row and in the detail panel?
- **Mark as sent:** the dialog, from an Apply next row, the detail panel and the application's page.
- **Editing history:** changing an event's day, removing the latest event, "Not sent after all", "Change the CV sent".
- **Apply next additions:** external rows, "Add a job by hand", and the "No longer listed" group.
- **States:** no applications yet, nothing active, only finished, no CV recorded, at the cap, both delete confirmations.
- **Phone, dark theme, Italian** (longer strings), keyboard and focus.

**Settled by [Decide the application tracker](32-application-tracker.md)** ([ADR 0029](../../adr/0029-application-tracker.md), which holds the EN/IT copy). Design these, don't re-decide them:
- **States:** `saved`, `applied`, `interviewing`, `offer`, `rejected`, `withdrawn`. Any move between the sent ones; the likely next step is offered first.
- **History:** one editable day per move. Only the latest event can be removed.
- **The page** lists sent applications only, in two views with counts and a fixed order. No filters, search box, sortable columns, board or charts.
- **Row content:** title and company, state, days since the latest event or "No reply for n days" from 21 days, next step with "Overdue", "No longer listed", "External".
- **Recorded by the user:** one notes field (5,000 characters, autosaved, with a hint about other people) and one next step (a date plus an optional label). No contacts.
- **The dialog:** CV and date. It proposes the CV tailored for this job, then the active one, then "No CV recorded".
- **On Search,** a sent job shows its state and a link instead of Save.

**Settled by DESIGN.md:** solid yellow only for the next action, and vermilion only as it already defines it; no shadow except on the one raised plane; the sent CV's own page.

Use the `prototype` and `impeccable` skills. Write the result back to DESIGN.md, and to ADR 0029 if behaviour changes.

## Answer

Resolved 2026-12-24 with the owner, in eight questions asked one at a time. Prototype: [PROTOTYPE-index.html](../prototypes/33-applications-page/PROTOTYPE-index.html). It opens on the result; the pink bar's step menu shows every variant.

1. **List row: "A · Strip under the title"**, over the recommended date-led row with a strip, a table of stations, and a folded history. Stops run in the order things happened, so going back adds one at the right. One list, no groups, next step at the far right.
2. **Opening an application: "A · Its own page"**, over a plane beside the list.
3. **Mark of a sent job: "A · The strip's last stop"**, over a square postal label and plain words. The detail panel shows the whole strip, and "View application" replaces Save.
4. **Mark as sent: "A · One CV field"**, over the recommended list of likely CVs. The CV's reason moved to the help line, because it was cut off inside the field.
5. **Editing history: "B · A dialog"**, over the recommended editing on the strip, and an open log.
6. **Next step: "C · Across the top"**, edited in place, over a side card and a dialog. Notes are one always-open, autosaved field.
7. **Apply next: "B · One button, the rest in a menu"**, over all actions under the title. External rows, "Add a job by hand" and the "No longer listed" group are the same in both.
8. **Empty page: "A · Plain sheet"**, over one with an example strip.

**Drawn without a separate question** (recorded in DESIGN.md):
- a move is recorded as of today with one press, and the toast offers Undo;
- histories of more than five moves fold in the list;
- square end stops for finished applications;
- "Overdue" and "No reply" in ink, because yellow and vermilion have fixed meanings;
- the posting's text on the application's page;
- "Notes and next step" in the Apply next menu when the job has either;
- the cap line, both delete confirmations, the smaller empty states, and where focus goes.

**Changed in ADR 0029:**
- `editHistory` replaces `setEventDate` and `removeLatestEvent`, because the dialog saves everything at once.
- What each toast's Undo covers. "Change the CV sent" and "Not sent after all" have none, because the old CV copy may already be deleted. Undoing a move also restores the next step it cleared.
- A saved job can have a page of its own.

**Checked on the prototype:**
- 23 screens at 390, 768, 1024, 1440 and 1920px, in light and dark, EN and IT (460 combinations): axe (WCAG 2.2 A and AA) and horizontal overflow. One finding remains, at 390px in English: an open "…" menu partly covers the button below it, as menus do.
- 13 scripted interaction checks in English, mostly by keyboard, including focus, Escape, errors, Undo and announcements.
- **Not checked:** real screen readers, browsers other than Chromium, and native date fields in an Italian browser. "View sent CV" is a dead link here; its page is in the [CV builder prototype](../prototypes/27-cv-builder/PROTOTYPE-index.html).
