Type: prototype
Status: resolved
Assignee: claude (session 2026-12-23, CV builder prototype)
Blocked by: 26
Map: ../map.md

# Prototype the CV builder

## Question

Given the schema from [Decide the CV content schema, cloning and the active CV](26-cv-content-schema-and-active-cv.md), how should the CVs page and the CV editor look and behave in Variant C's shell?

The answer should cover:
- **The CVs page:**
  - the list of a user's CVs (name, language, target role, last edited, active marker, clone lineage);
  - creating, cloning ("Duplicate for another role"), deleting and setting the active CV;
  - the empty state.
- **The editor:**
  - form-per-section or a document-like editor;
  - adding, ordering and removing entries (experience, education, projects);
  - autosave or explicit save, and validation messages from the Zod schema;
  - Italian-length labels.
- **Skills:**
  - the skill picker with autocomplete over EN/IT labels and aliases ([0017](../../adr/0017-skill-extraction-and-normalization.md));
  - confirming suggested skills, and showing a skill's demand in the target role's market next to it;
  - the ✓/✗ chip vocabulary from DESIGN.md.
- **Target role and market-fit:**
  - the role picker;
  - ADR 0020's market-fit card on the CV page ("Frontend developer · Remote · 214 jobs · last 90 days", ranked gap list with "asked in", covered list, scope switch), consistent with the insights page's card ([Prototype the market insights page](24-prototype-market-insights-page.md)).
- **PDF:**
  - one or two templates, EN and IT;
  - live preview against export;
  - export client-side with `@react-pdf/renderer` ([0005](../../adr/0005-private-r2-for-cv-files.md)): what the preview shows while fonts load, and file naming.
- **Hooks for later phases, without designing them:** where "Import from PDF/DOCX" and AI suggestions will sit, and the sandbox's "(demo)" CV label ([0023](../../adr/0023-recruiter-sandbox-and-guest-lifetime.md)).
- **Accessibility and breakpoints:** keyboard reordering, focus after add/remove, the five breakpoints including phone (editing on phone may be read-mostly: decide).

**Settled by [Decide the CV content schema, cloning and the active CV](26-cv-content-schema-and-active-cv.md)** ([ADR 0026](../../adr/0026-cv-content-schema-cloning-and-active-cv.md)). Build against its schema, don't re-decide it:
- **Fields:** sections `basics` (full name, headline, email, phone, city + country, up to 6 links), `summary`, `experience`, `education`, `projects`, `certifications`, and the `privacyConsent` toggle (on by default for IT CVs). Plain text only, bullets as `highlights[]` (≤8 × 300 characters).
- **Dates:** `YYYY-MM` or `YYYY`, with "present" as an empty end. The user's own entry order, plus a one-click "Sort by date". Limits per ADR 0026's table.
- **Validation is lenient:** saving never fails on missing fields. Limits are hard (show counters near the limits). `cvCompleteness()` warnings sit by the fields and appear once before export, never blocking.
- **Skills:**
  - `cv_skill` covers skills and spoken languages (Languages block, CEFR or native level);
  - `years` is an optional 0–40 field with a "Suggest 4 y · from 2 roles" one-click suggestion;
  - experience and project entries carry skill tags (adding a tag adds the CV skill, removing a CV skill strips its tags);
  - show "used in 3 roles, 1 project";
  - a retired skill shows a "retired" mark.
- **Target role:** an explicit role Select (no free-text title). Picking a role fills an empty headline. The "Not listed? Pick the closest family" help text. With no role, the market-fit card is replaced by the inline prompt.
- **CV list:** name, EN/IT tag, target role, last edited, active marker, "Cloned from <name>" (one level).
- **Clone dialog:** name (default "<source> (copy)"), target role, language. The clone isn't made active; a toast offers "Make active". A cross-language clone shows the "Text copied from … Translate it into Italian." notice until the first edit to its text. That notice is where a later "Translate with AI" sits.
- **Active CV:** the first CV becomes active automatically. Deleting the active CV hands over to the newest CV in the same language, with a toast naming it.
- **Caps:** at 5 / 20 / 50 CVs, the buttons stay enabled and explain on click.
- **Language:** the CV's language (not the UI's) drives PDF headings, dates, "present", skill labels and the privacy sentence. Changing `language` shows "This changes headings and skill names only, not your text."
- **Import hook:** import always creates a **new** CV through a review step (proposed content, skills to confirm, unresolved mentions, warnings). The review screen itself belongs to the AI-features design; here, only where its entry point sits.
- **Stale documents:** a CV that fails validation opens read-only as "needs repair".

**Still for this prototype:**
- **Name the template set** (`cv.template` CHECK enum; `classic` is the placeholder first value). Draw the per-entry "Tech:" line and "React · 4 y" as template options.
- **Draw DESIGN.md's new no-CV states** (rail select, Search "—" and importance-only chips, detail panel line, Apply next, insights) and the CVs page empty state.
- **The "View sent CV" view of a snapshot**, re-rendered with today's template (minimal: where it opens and its "Rendered with today's template" note).

Use the `prototype` and `impeccable` skills, following DESIGN.md and PRODUCT.md. Output: the prototype linked from this ticket, plus DESIGN.md updates for any new components (editor sections, the skill picker, the template preview).

## Answer

Resolved 2026-12-23. The owner picked every open point on the prototype, one question at a time.

**Prototype:** [prototypes/27-cv-builder/PROTOTYPE-index.html](../prototypes/27-cv-builder/PROTOTYPE-index.html). It opens from disk.
- **Rounds:** nine, one question each, chosen with `?round=1..9` and `?variant=…`. The round guide is at the top of `cv-proto.js`.
- **Phone:** `?round=9&frame=phone` shows a 390px frame.
- **Files:** demo data in `cv-mock.js` and `cv-nocv.js`, EN/IT strings in `cv-i18n.js`.
- **State panel:** the pink bar's "state" panel shows what `core/cv` would hold.

**Decided:**
1. **Structure: "B · Paper".** The CV page is the editor: the template's page at real proportions, every printed field editable in place. It won over A (a stack of form sections) and C (tabbed form plus live preview).
2. **Saving: autosave.**
   - It saves after 700ms of quiet. The status reads "Saved 18:40", "Saving…" or "Not saved, retrying…", and leaving the page is guarded while a save is pending or failed.
   - A field status line in the bar shows the focused field's counter from 80% of its Zod limit, and its warning.
   - "N things to check" walks focus through `cvCompleteness` warnings.
3. **Plane: "B2 · Tray".**
   - Entry details (dates, ongoing, location, URL, skill tags, ↑ ↓ / Remove / Sort by date) open in a non-printing tray under the selected entry, on the airmail ground.
   - The plane holds collapsed CV settings, then the market-fit card, then Skills and languages.
   - Keyboard: Alt+↑/↓ reorders and focus stays on the arrow, with a live "Moved to position 2 of 3." Add focuses the first field. Remove toasts Undo and focuses the next entry.
4. **Templates: `letter` (default) and `compact`**, replacing the `classic` placeholder; Sidebar was dropped.
   - Both share `template_options` `{ techLine, skillYears }`: the "Tech:" line under entries (on by default) and "React · 4 y" (off by default).
   - Printed skills are ordered by demand, then years, then label.
5. **Years suggestion:** "Suggest 4 y · from 2 roles" shows only while years is empty. When years is set and differs from the dates, a quiet "Your dates say 8 y" shows only while that row has focus.
6. **CVs empty state: "N1 · Plain sheet".** "No CV yet", what a CV turns on, New CV (opening the New CV dialog: name, language, target role) and Import · later. The first CV becomes active with a toast.
7. **No-CV states: as drawn,** confirming DESIGN.md:
   - Search shows "—" in a kept Match column, Best match is disabled with its reason, and chips show importance only, with a legend line;
   - the detail panel shows "Add a CV to see how you match" (or "Choose a CV" when CVs exist);
   - Apply next disables Re-sort with its reason;
   - insights uses role 0 plus a Meta line;
   - the rail select reads "No CV yet" → "Create a CV", or "Choose a CV";
   - with CVs but none active, each page shows one line linking to CVs.
8. **Translate notice: "K1 · Banner"**, a dashed notice under the editor header with the "Translate with AI · later" hook.
9. **Export: "X1 · Proof sheet".**
   - Export opens a right slide-over with the exact `@react-pdf/renderer` PDF, the file name (`Alex-Rossi-CV-IT.pdf`), "This is the exact PDF. The editor page is a close approximation.", and Download in Ink.
   - The first export shows "Preparing PDF…" while fonts load.
   - The completeness check is asked once per CV ("Fix it" / "Export anyway"), remembered in `localStorage`.
10. **View sent CV: "V2 · Full page"** (the owner's pick over the recommended slide-over). It is its own read-only page from the application:
    - the page at full size, the "Rendered with today's template (Letter)…" note, Download PDF;
    - "Frozen when sent" (CV name, target role, language, skill count);
    - a link to the current CV, or "The original CV was deleted…".
11. **Needs repair: "R2 · Readable list".**
    - The saved fields are shown as labelled rows by section, with the failing field outlined in dashed ink and the Zod issue as its reason.
    - Actions: Copy all text, Download data (JSON), Delete. Export and Duplicate are off. The "Needs repair" tag appears on the row and the header, and the skills still count for matching.
12. **Phone: "P1 · Read-mostly"** (<768px):
    - the page scaled to width, Export / Make active / Duplicate, the market-fit card and skills;
    - "To edit it, use a tablet or computer."
    - At 768–1023px the plane is the "CV details" slide-over sheet.
13. **CVs list:** the ledger rows as drawn, ordered **active first, then last edited**.
    - At the cap, New CV and Duplicate stay enabled and explain on press.
    - The import entry point sits beside New CV.

**Hooks placed, not designed (for [Prototype the AI features UI](31-prototype-ai-features-ui.md)):**
- Import from PDF or DOCX: beside New CV and in the empty state;
- Translate with AI: in the translate notice;
- Suggest skills from my experience: in Skills and languages;
- Improve this entry with AI: in the entry tray.

**Written back:**
- **[DESIGN.md](../../../DESIGN.md)** and the `.impeccable/design.json` sidecar:
  - Layout gains a CV pages section (list, editor, plane, breakpoints, empty state, sent-CV page);
  - new components: Paper editor, Entry tray, Save status and field status line, Skill picker, Skill rows, CV templates, PDF proof sheet, CV dialogs, Translate notice, "Later" hooks, Needs repair, Toasts and limit lines;
  - the No-CV states, marked as drawn, gain the "none active" line;
  - the Two Planes Rule covers the proof sheet;
  - new Do's and Don'ts: no yellow and no vermilion on CV pages, honest paper, no phone editing.
- **[ADR 0026](../../adr/0026-cv-content-schema-cloning-and-active-cv.md):**
  - the `template` enum `letter | compact` (default `letter`);
  - new `template_options` JSON, copied on clone and frozen in snapshots;
  - a "Templates and PDF export" section (fonts, print order, file name);
  - autosave;
  - the once-per-CV export check in `localStorage`;
  - the needs-repair view (`parseCvContent` must return the raw document and the issue path);
  - the sent-CV page.
- **[GLOSSARY.md](../../../GLOSSARY.md):** Template (Lettera, Compatto), Template options, Proof sheet and Needs repair.

**New Phase 0 checks:**
- `@react-pdf/renderer` lazy-loaded in the OpenNext client build: chunk size, first render of a two-page CV with both font families registered on a mid-range phone, and the Italian hyphenation callback;
- `field-sizing: content` support, with the auto-grow fallback.

