Type: prototype
Status: resolved
Assignee: claude (session 2026-12-24, AI features prototype)
Blocked by: 27, 29, 30
Map: ../map.md

# Prototype the AI features UI

## Question

Given the catalogue from [Decide the AI feature catalogue and its guardrails](29-ai-feature-catalogue-and-guardrails.md) and the editor from [Prototype the CV builder](27-prototype-cv-builder.md), how do the AI features look and behave in the "Raccomandata" world?

The answer should cover:
- **Import review:** the screen between upload and a new CV: proposed content per section, skills to confirm one by one, unresolved mentions, `draftToContent` warnings, the detected language, and confirm or discard ([0026](../../adr/0026-cv-content-schema-cloning-and-active-cv.md)). Plus the progress state while parsing, and failure.
- **Suggestions in the editor:** where they appear (per section or entry), accept or dismiss item by item, showing what would change, and "suggest skills from my experience".
- **Translate with AI:** from the cross-language clone's "translate it" notice, reviewing the translation before it replaces the text.
- **Market-grounded review:** the reframed "typical strong candidate" review, next to the market-fit card.
- **Provider and caps:**
  - the per-user provider switch;
  - which model produced an output;
  - the cap-reached ("Demo AI limit reached for today.") and provider-down states;
  - the guest demo label.
- **Accessibility and breakpoints:** focus when suggestions arrive, live regions for streaming, and phone behaviour.

**Settled by [Prototype the CV builder](27-prototype-cv-builder.md)** (DESIGN.md "CV pages" and its components). Design into these spots, don't move them:
- **Entry points, already drawn as dashed "· later" hooks:**
  - Import from PDF or DOCX: beside New CV on the CVs list, and in the empty state;
  - Translate with AI: inside the cross-language clone's translate notice, a banner under the editor header;
  - Suggest skills from my experience: under the skill picker in the plane's Skills and languages;
  - Improve this entry with AI: in the entry tray's header row.
- **Editor shape:** the CV page is edited in place ("Paper"). Per-entry detail lives in a non-printing tray under the selected entry. The right plane holds CV settings, market fit, then skills. Below 1024px the plane is a "CV details" sheet, and phones are read-mostly. So suggestions must fit the tray, the plane or a sheet, never the white page itself, which stays what prints.
- **Saving is autosave**, with a "Saved / Saving… / Not saved, retrying…" status. Accepting a suggestion is an edit like any other (undo through the toast pattern).
- **Market-grounded review:** sits beside the market-fit card in the plane.
- **The PDF proof sheet** is the one place where the exact output shows.
- **No yellow and no vermilion** on CV pages (DESIGN.md Don'ts).

**Settled by [Decide the AI feature catalogue and its guardrails](29-ai-feature-catalogue-and-guardrails.md)** ([ADR 0027](../../adr/0027-ai-feature-catalogue-and-guardrails.md)). Design these, don't re-decide them:
- **Catalogue:** Import, Suggest skills, Improve this entry, Translate with AI, Market-grounded review and **Tailor for a job** (new). There's no cover letter.
- **Proposals:**
  - features 2–6 return item-level proposals (`replace` a field, `add_highlight`, `remove_highlight`), each with a one-line reason in the UI locale and the proposed text in the CV's language;
  - accept or dismiss one at a time; accepting is an ordinary edit (autosave, undo toast);
  - "Accept section" exists only in Translate;
  - a revisit shows only open proposals, with "2 accepted · 1 dismissed";
  - a quiet withheld line: "1 suggestion withheld: it added details not in your CV."
- **Market review output:** a verdict plus up to 6 points (strength / gap / unproven), each optionally linked to a skill and an entry. Gaps come from code.
- **Tailor:**
  - from the job detail panel, "Tailor a CV for this job" first opens a copy dialog (name "<CV name> · <company>", same language, not made active), then the editor on the copy with proposals;
  - at the CV cap, it offers "Tailor the active CV instead";
  - in the editor, "Tailor for a job…" picks a saved job;
  - missing skills appear as gaps, never as proposals.
  - The job detail panel needs a new hook.
- **Streaming:** only Translate and Tailor stream, element by element (each element appears once checked). The other features show a progress state.
- **Caching:** results are cached per CV and input, and a revisit shows them instantly. **Regenerate** makes a new call.
- **Provider and caps:**
  - a provider chip in every AI result panel's header ("Claude ▾") sets the user's override (the same column as Account → AI provider); its popover shows "AI today: 55% left", a share, never dollars;
  - attribution "Claude Sonnet 5.6 · 18:40" on every result;
  - provider down: "Try again · Use OpenAI", a one-off, with the disclosure line updating first;
  - the EN/IT copy for all caps, provider down, invalid output and withheld is in ADR 0027; buttons stay enabled and explain on click.
- **Transparency:**
  - a one-line disclosure at every AI entry point, naming the provider the switch will use ("Sends this entry to Claude (Anthropic, US) · Privacy");
  - a one-time first-use notice (what is sent, to whom, US, 30 days, no training, proposals only) with "Got it";
  - import's version says the whole document is sent.
- **Import review:**
  - fields flagged "Not found in your file — check it" (text path), or a line saying no such check was possible (native PDF);
  - for guests, the notice "Demo account: anything you upload is deleted with the account, 30 days after your last visit. No CV to hand? Try a sample." plus a **Try a sample CV** button.
- **Needs repair:** every AI entry point is **hidden** (this answers "how the needs-repair state hides AI actions").
- **Phasing:** P4a: Improve entry, Suggest skills, provider chip, notices. P4b: Import. P4c: Tailor, Market review, Translate. Prototype all of it, but P4a's pieces first if time runs short.

**Settled by [Decide the CV import pipeline](30-cv-import-pipeline.md)** ([ADR 0028](../../adr/0028-cv-import-pipeline.md), which holds all the EN/IT copy). Give these a layout, don't re-decide them:
- **Upload:** file refusals show at the picker, and nothing is stored. There are eight messages, for example wrong type, password and too much text.
- **Five states:**
  - `needs_choice`: a question before any AI call. For a scan or garbled text: "Send the file · Cancel". For a page without text: "Import the text we found · Send the whole file". It names the provider and says contact details and any photo are included.
  - `reading`: "Reading your CV… You can leave this page; we'll keep the file." Usually about 5–10 s on Claude (an estimate), at worst about 2.5 minutes. There's no percentage to show.
  - `ready`: the review.
  - `failed`: the reason, with "Try again · Use OpenAI for this import · Remove". For a scan, switching provider repeats the whole-file warning.
  - `confirmed`: the new CV, with "Original file" to download.
- **Unfinished imports appear on the CVs list** as Reading, Ready to review, Needs your choice or Failed, so the user can come back. Decide where they sit beside CVs, and how the stored-import count shows ("2 of 3 imports").
- **Discard and Remove delete the file at once.** Say so in the confirm step. Unconfirmed imports go after 30 days.
- **In the review:**
  - "Not found in your file" flags on the text path, or the line saying no check was possible for a whole file;
  - for `other` languages, a notice plus an EN/IT choice preset to the interface language; the language field is highlighted when our detector disagrees with the AI;
  - a note when a page had no readable text and the user imported the rest.
- **One import is read at a time per user.** A second one needs a calm "wait for the first" state (copy not written yet).

**Raised by it:**
- **Import review on phone:** the CV editor is read-mostly on phone. Decide whether import (upload and review) is also desktop-only, or the one phone exception.
- **Translate review:** the translation replaces text across the whole page. Decide whether its review is a diff in a sheet, or the page in a read-only "proposed" state.
- **AI suggestions and autosave:** decide whether an accepted suggestion saves immediately like typing. (ADR 0027 already says accepting is an ordinary edit and that needs-repair CVs hide every AI entry point; what remains is the visual and timing detail.)

Use the `prototype` and `impeccable` skills, following DESIGN.md and PRODUCT.md. Output: the prototype linked from this ticket, plus DESIGN.md updates for new components (suggestion card, review diff, provider switch).

## Answer

Resolved 2026-12-24. The owner picked every open point on the prototype, one question at a time.

**Prototype:** [prototypes/31-ai-features/PROTOTYPE-index.html](../prototypes/31-ai-features/PROTOTYPE-index.html), opens from disk; it loads the CV builder prototype and adds the AI pieces over it. Eight steps (`?step=1..8&v=…`), listed at the top of `ai-proto.js`; the pink bar also picks the mock AI's answer, EN/IT and the theme. Fictional data and mocked AI only.

**Decided:**

1. **Suggestions in the entry tray: "A · Stack"** (owner, 2026-12-24), over "One by one" and "Side by side". Every suggestion is listed with its change, its reason, and Accept / Dismiss at the right. Small edits show a word diff in ink; a reordered sentence shows the old line struck through above the new one. Hovering or focusing a suggestion outlines its line on the page.
2. **Accepting and undoing: "U2 · Receipt"** (owner, 2026-12-24), over an undo toast. An answered suggestion shrinks in place to "✓ Accepted · Rewrite highlight 1 · Undo" (dismissed ones too); receipts stay until the panel closes and undo in any order. An accept saves at once, without typing's 700ms wait. If the line was edited by hand since, "edited since" replaces Undo. After closing, a revisit shows only what's left plus the counts. **Amends ADR 0027** ("undo toast"); Remove entry keeps its toast.
3. **Unfinished imports: "L1 · Own group"** (owner, 2026-12-24), over rows among the CVs and a side sheet. An "Unfinished imports" sheet above the CVs, one compact row per file (status, one action, Remove), gone when nothing is unfinished. The count reads "3 of 3 import files stored", in the group's header and on the import page, because a confirmed import's original still counts; a CV made from one shows "Original file: …" on its row. At the cap, Import stays enabled and explains on press. The import has its own page (upload, then one sheet per state).
4. **Import review: "R1 · Page and checklist"** (owner, 2026-12-24), over sheets per section and three steps. The draft is shown as the finished page with doubtful fields outlined and numbered; the plane holds the same numbers to check, "Changed to fit" (`draftToContent` warnings), name and language, then skills, with Create CV and Discard always in view.
   - Only flagged fields can be corrected in the review. Corrections and ticks live in the page until Create CV, so leaving asks first; the import stays on the list.
   - Skills (spoken languages included) all start unticked, with no "tick all"; creating with none ticked is allowed, with a line saying match scores need them.
   - After Create CV the editor opens on the new CV, not active unless it's the first; the toast offers "Make active".
5. **Import on phone: "P1 · All of it"** (owner, 2026-12-24), over upload only and not at all. Upload and review both work below 768px: the checklist first, the page preview under it, Create CV and Discard fixed above the tab bar. Correcting flagged fields in the review is the **only** exception to "no CV editing below 768px"; after Create CV the phone lands on the read-mostly CV.
6. **A second CV has to wait: "W1 · Say what will happen"** (owner, 2026-12-24), over a shorter line always started by hand.
   - While the first is read: "Your file is saved. We read one CV at a time, and "{file}" is being read now. Stay on this page and yours starts next, or come back later to start it." / "Il file è salvato. Leggiamo un CV alla volta e ora è il turno di "{file}". Resta su questa pagina e il tuo partirà subito dopo, oppure torna più tardi per avviarlo."
   - The first has finished and the page was left: "Your file is saved and ready to read." with "Start reading" / "Il file è salvato e pronto per la lettura." with "Avvia la lettura".
   - List labels: Waiting, then Not started / In attesa, poi Da avviare. Both are derived from a stored, unread file; the five database states stay. **Amends ADR 0028** (this copy, and "an open import page starts its own read when the one before it finishes"; nothing starts in the background).
7. **Suggestions after an accept: "K1 · Keep them"** (owner, 2026-12-24), over clearing them on a hand edit and clearing them on any edit. A revisit loads the latest `ai_result` for that CV, task and target, whatever the CV's current `input_hash`. A suggestion whose line has changed says so and can't be accepted. New suggestions come only from Regenerate, which counts towards the cap. The 30-day and CV-delete removals stay. **Amends ADR 0027** ("any CV edit changes `input_hash`" no longer hides saved suggestions; the row needs its target, e.g. the entry id, to be found again).
8. **Translation review: "T1 · Proposed page"** (owner, 2026-12-24), over a side sheet with two columns. The CV page shows the translation, washed in Selected Blue until answered, with a bar per section: Accept section, Keep original, Show original (the source under each line). The page is read-only during the review; the plane lists the sections and what's left. "Finish later" returns to the editor and the notice becomes "Translation: 3 sections left to review. Continue".
   - Four sections: Headline and profile, Experience, Projects, Education. Lines appear as they arrive; a section can be answered once all of it has. Answers show the U2 receipt with Undo.
   - A line failing the number, date and URL check stays in the source language, dashed, and says why: "Left in English: the numbers in the translation didn't match." / "Rimasto in inglese: i numeri della traduzione non corrispondevano." A line edited since is left as the user wrote it.
   - No Translate button on phone.
9. **Tailor's suggestions: "J1 · All in the plane"** (owner, 2026-12-24), over the entry trays. A "Suggestions for Brightwave" panel tops the plane with every suggestion grouped by entry, then "Asked for, not on your CV" (the job's gaps, from code, with the usual gap chips), the withheld line and the footer. Hover or focus outlines the line on the page; an entry's name scrolls to it. Below 1024px the panel sits above the page.
   - **Job panel:** "Tailor a CV for this job", a plain button under Save to Apply next and Open posting. Not on phone.
   - **Copy dialog:** the name ("<CV name> · <company>", editable), what stays unchanged, the disclosure, "Create copy and tailor". Nothing is sent before that press.
   - **At the CV cap:** the button explains and offers "Tailor the active CV instead", with "That edits your active CV, so your match on other jobs can change."
   - **Editor:** "Tailor for a job…" beside Duplicate opens a list of saved jobs and edits the open CV, with no copy.
10. **Market review: "M2 · Inside the card"** (owner, 2026-12-24), over a panel of its own. "Review my CV against the market" sits under the market-fit figure. The review opens there with the verdict, Strengths, and "On your CV, but not shown"; advice on gaps goes under each skill in the card's "Missing from this CV" list, marked with the AI sparkle and without repeating the row's figure.
   - Advice only, no Accept. "Show on page" scrolls to the entry. A point whose figures don't match is withheld: "1 point withheld: its figures didn't match the market data."
   - After a CV edit the review stays, with "Your CV has changed since this review. Regenerate it to include the changes."
   - Hidden without a target role or with too few jobs, and on phone.
11. **Headline and profile: "H1 · Same panel under the profile"** (owner, 2026-12-24), over leaving them out of Improve. Clicking the profile opens the tray with "Improve headline and profile with AI": one request, one card each.

**Drawn without a separate question** (recorded in DESIGN.md): the suggested-skill rows; the first-use notice inside the panel, before any request; the provider chip's popover; Regenerate with the disclosure in the panel footer; where focus goes and what is announced; no AI entry point on phone except import.

**Checked on the prototype:**
- The main flows with the keyboard, including focus and announcements when results arrive.
- axe (WCAG 2.2 A and AA) on 15 screens, in light and dark at 1440px and at 390px, with reduced motion on. Languages were alternated, not every combination run. No violation in the AI pieces.
- Overflow at 390, 768, 1024, 1440 and 1920px.
- **Not checked:** real screen readers, real AI output, and a real browser other than Chrome.
- **Found outside the AI pieces,** now in DESIGN.md's follow-ups: the plane overflows at 1024px in Italian, the CV page's contact and location fields are under 24px, and the Apply next label lacks its count.

**Written back:**
- **[DESIGN.md](../../../DESIGN.md)** and the `.impeccable/design.json` sidecar: AI panel, Suggestion card, Suggested skills, Tailor for a job, Translation review, Market review and CV import replace the "Later" hooks; accessibility rules for AI results; the phone exception.
- **[ADR 0027](../../adr/0027-ai-feature-catalogue-and-guardrails.md):** receipts instead of the undo toast; saved suggestions survive CV edits, found through the new `ai_result.target`; the Translate review; no AI on phone except import; six lines of new copy.
- **[ADR 0028](../../adr/0028-cv-import-pipeline.md):** the waiting import and its copy, plus the import cap's copy. **[ADR 0026](../../adr/0026-cv-content-schema-cloning-and-active-cv.md):** what replaces the translate notice during a review.
- **[GLOSSARY.md](../../../GLOSSARY.md):** receipt, accept section, result target, waiting / not started, unfinished import, review point.
- **[The map](../map.md):** new Phase 0 checks. The Application tracker fog became [Decide the application tracker](32-application-tracker.md).
