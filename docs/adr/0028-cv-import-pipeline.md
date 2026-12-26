# 0028. CV import: extract and redact locally, one AI call while the user waits, and originals kept only as long as they're needed

- Status: Accepted, pending verification in later build tickets (waiting state and copy added by [Prototype the AI features UI](../planning/issues/31-prototype-ai-features-ui.md); 2026-12-25: owner-only until the targets are met, per [Decide the final phased ticket breakdown](../planning/issues/35-final-phased-breakdown.md))
- Date: 2026-12-24

## Context

[0026](0026-cv-content-schema-cloning-and-active-cv.md) fixes the boundary: the AI fills `CvImportDraft`, `draftToContent` maps it, the draft waits in `cv_import` until the user confirms, and import always creates a new CV. It caps files at 5 MB and 10 pages. [0027](0027-ai-feature-catalogue-and-guardrails.md) fixes the cheap tier, one retry on the same provider, text first with contact redaction, inline base64 only, the "not found in your file" flag, the sample CVs and the eval fixtures. [0005](0005-private-r2-for-cv-files.md) puts originals in a private EU R2 bucket. This record decides everything between the upload and the draft.

Facts it rests on ([research 30](../planning/research/30-cv-files-on-workerd.md), 2026-12-24, partly measured in local workerd):
- `unpdf` and `mammoth` both run on workerd. Inside the OpenNext bundle this is unverified.
- `mammoth` silently drops Word headers, footers, and text boxes without a VML fallback. `extractRawText` also drops link targets and soft line breaks.
- `unpdf`'s text holds link labels, not addresses; `extractLinks` returns the addresses. Text follows drawing order, so columns can interleave.
- A PDF with a broken font map gave thousands of characters, 100% of them garbage (0% for normal text).
- A PDF's page count is exact and takes milliseconds. A DOCX has no reliable page count without layout.
- A PDF needing a password throws `PasswordException`. One that only restricts printing or editing opens normally, but Anthropic's docs say "no passwords/encryption".
- A 149 KB DOCX unpacked to 150 MB; a Worker isolate has 128 MB.
- No wall-clock limit applies while the client stays connected. After a disconnect, work gets at most 30 s.
- Workflows keep payloads and step returns for 7 days by default, and retry a step 5 times.
- Anthropic measured Haiku 5.5 at 581 output tokens/s. OpenAI publishes no figure for gpt-6-luna.
- Haiku 5.5's thinking counts toward `max_tokens` (`claude-api` skill).
- Next.js limits Server Function bodies to 1 MB, and its client [sends them one at a time](https://nextjs.org/docs/app/guides/server-actions), so a long call would hold up every other action in the tab, autosave included.

Decided in [Decide the CV import pipeline](../planning/issues/30-cv-import-pipeline.md).

## Decision

### Two requests, with the row as the source of truth

```mermaid
sequenceDiagram
  participant B as Browser
  participant W as web Worker
  participant D as D1 (cv_import)
  participant R as R2 (EU)
  participant A as AI provider
  B->>W: 1. upload
  W->>W: check file, count pages, extract text
  W->>D: insert row (inside the cap)
  W->>R: put original
  W-->>B: reading | needs_choice | refused
  B->>W: 2. read (after the user's choice, if one is needed)
  W->>D: claim the row
  W->>R: get original, extract again, redact
  W->>A: one structured call
  W->>D: save draft, status ready
  W-->>B: ready | failed
```

- **Upload** checks the file, extracts its text to decide the path, inserts the row, then stores the original. **Nothing is stored until every check passes.** If the R2 write fails, the row is deleted.
- **Read** claims the row, extracts again from the original, redacts, makes the call and saves the draft. Extracting twice costs under a second, and means **extracted text is never stored or logged**.
- **The page shows progress until read finishes.** If the user leaves or reloads, the work has up to 30 s to finish, and the CVs list shows the import's state.
- **The claim is one conditional `UPDATE`** that sets a fresh `attempt_id` and `attempt_started_at`. It succeeds only if no live attempt exists on this row and the user has no other import being read. Two tabs can't pay twice, and each user reads one import at a time.
- **A second import waits.** Its row is `reading` with no `attempt_id`: the file is stored and no call has been made. Nothing starts it in the background. If its page is open when the import before it finishes, the page sends the read request itself; otherwise the user presses "Start reading". The page can learn this by re-reading the import's state; the claim still decides.
- **An attempt older than 3 minutes is interrupted.** Pages show it as failed without writing; the next claim or housekeeping updates the row. Drafts are saved with `WHERE attempt_id = ?`, so a late attempt can't overwrite a newer one.
- **Both requests are route handlers**, built with **`defineRoute`**: the same actor, capability, input and `Result` handling as `defineAction`, plus a same-origin check, which Next.js only does for Server Functions. Import is the only user of it. Confirm, discard and everything else stay `defineAction`.

### File checks

- The browser checks size and extension for quick feedback. **The server decides from the content**; `File.type` and the extension prove nothing, so a real PDF named `cv.docx` is imported as a PDF.
- **Order:** size → signature → open → pages → text length.
  - **PDF:** `%PDF-` in the first 1,024 bytes, then `unpdf` opens it and gives `numPages`.
  - **DOCX:** ZIP signature, then `[Content_Types].xml` declares the plain Word document type. `.docm` and `.dotx` are refused, because `mammoth` would accept them.
  - **Compound file signature:** an `EncryptedPackage` entry means a password-protected DOCX; otherwise it's an old `.doc`.
- Hand-written, about 60 lines. The `file-type` package adds 159 KiB and can't tell the last two apart.
- **Unzip limits:** `fflate` unpacks only the parts we need, with a cap per part and in total, checked before inflating. `mammoth` gets a rebuilt ZIP, never the upload.

| Limit | PDF | DOCX |
|---|---|---|
| File size | ≤ 5 MB | ≤ 5 MB |
| Pages | ≤ 10, exact | not checked |
| Extracted text | ≤ 30,000 characters | ≤ 30,000 characters |

The text limit protects cost and output size, which is what the page limit was for. It equals about 10 ordinary CV pages, and an estimated 10–13k output tokens. It's checked before the AI call, so an overlong CV costs nothing.

### Extraction

**PDF, through `unpdf`:**

| Finding | Path |
|---|---|
| ≥ 200 readable characters, ≤ 5% garbage, text on every page | **Text path**, no question |
| < 200 readable characters, or > 5% garbage | **`needs_choice`**: send the whole file, or cancel |
| Good text, but a page with < 30 characters | **`needs_choice`**: import the text found, or send the whole file |

- **Garbage** is the share of control, private-use, unassigned and U+FFFD characters among non-space characters.
- **Link addresses** from `extractLinks` are appended to the text before redaction.
- **Columns:** the text is sent as extracted. If the two-column fixtures miss the targets below, columns are rebuilt in code from `extractTextItems` positions.
- **Hidden text** (white, tiny, invisible) comes through as normal text, so 0027's injection rules carry the defence.
- **A scan with print or edit restrictions** is refused with the password message, because the provider would reject it.

**DOCX, through `mammoth` plus our own reader:**
- `mammoth.convertToHtml` reads the body, keeping tables, line breaks, footnotes and link addresses. The HTML is turned into text and **never rendered**. Images are ignored.
- Our reader takes the text of headers, footers and the text boxes `mammoth` drops from the XML, removes repeats, and puts it first in a labelled block.
- A DOCX with under 200 readable characters is refused. There's no whole-file path, since Claude doesn't take DOCX.
- **If `mammoth` fails in the OpenNext bundle,** our reader is extended to cover the body. Running `mammoth` in the browser is dropped as a fallback: the losses are in the library.

**The whole-file path** is taken only after the user agrees, because the file can't be redacted. The question names the provider that will receive it. Consent covers that provider and that attempt only.

### Redaction and the call

- **Text path:** 0027's regex placeholders replace emails, phone numbers and URLs. **They're filled back in the read request, before the draft is saved,** because the placeholder map is never stored. (0027 had `draftToContent` doing this.)
- **One structured call** for the whole document, on 0027's cheap tier at effort `low`. Skills come back as mentions and are resolved in code, so there's no second stage.
- **`maxOutputTokens` is 16,000** (0027 said ~6k). The largest text we accept wouldn't fit in 6k.

  | | Typical | Reserved per attempt, at most |
  |---|---|---|
  | Text path | $0.002 | about $0.010 |
  | Whole file (Haiku 5.5, 10 pages ≈ 46K input tokens) | $0.003–0.006 | about $0.013 |

- **Time limit:** 75 s per attempt, two attempts at most.
- **Only our code retries.** The AI SDK's `maxRetries` is 0 and Gateway retries are off for `cv.import`, so retries can't multiply. This replaces 0027's "after the AI SDK's own transient retries" for this task.
- **Language:** `CvImportDraft.detectedLanguage` becomes **`en | it | other`**. The draft keeps the document's words; import never translates.
  - `other`: the review shows a notice, and the user picks EN or IT for headings and dates, preset to the UI locale.
  - A mixed document gets its main language, with no notice.
  - If 0027's EN/IT stopword detector disagrees with the model, the review highlights the language field.
- **The "not found in your file" check** runs in the read request, against the words **as the AI returned them**. Checking after `draftToContent` would flag every reformatted date. Its result is saved with the draft.

### States

```mermaid
stateDiagram-v2
  [*] --> reading: upload accepted, text usable
  [*] --> needs_choice: scan, garbage text, or a page without text
  needs_choice --> reading: user sends the file, or imports the text found
  reading --> ready: draft saved
  reading --> failed: error, or no result within 3 minutes
  failed --> reading: Try again, or Use the other provider
  ready --> confirmed: CV created
  needs_choice --> [*]: Cancel
  failed --> [*]: Remove
  ready --> [*]: Discard
  confirmed --> [*]: CV deleted
```

"Waiting" and "Not started" are labels, not states: `reading` with no attempt, while another import is or isn't being read.

Any unconfirmed import is deleted 30 days after upload. A failed whole-file attempt returns to `reading` only through a button that names the recipient again.

### Failures and what they cost

| `failure_code` | Cause | Automatic retry | Ledger |
|---|---|---|---|
| `provider_down` | overloaded, rate-limited, unreachable | one | released |
| `invalid_output` | schema-invalid answer | one | each attempt settled |
| `too_long` | answer cut off at 16,000 tokens | none | settled |
| `timeout` | no answer within 75 s | none | **settled at the reserved amount** |
| `interrupted` | the attempt never finished | none | **settled at the reserved amount** |
| `rejected` | the provider refused the file or the content | none | settled if usage is reported, else released |
| `cap_reached`, `rate_limited` | our own limits | none, no call made | nothing reserved |

- **Unclear calls count as spent:** the provider may have billed us, and the ledger is the only cap that acts before spending.
- An interrupted attempt's row stays `reserved`, which already counts toward the caps. Housekeeping settles it at `est_cost_micros`.
- `provider_down` and `invalid_output` share the one automatic retry.
- After a cap failure the original stays stored, so "Try again" works once the cap resets.

### Keeping and deleting originals

An original lives only while something needs it, and the import cap (0026: 3/20/50) counts what's stored.

| Event | Row and original |
|---|---|
| Refused by a check | never stored |
| `needs_choice`, `reading`, `ready`, `failed` | kept, counts toward the cap |
| Cancel, Remove, Discard | deleted immediately, slot freed |
| Confirm | kept with the CV, downloadable as "Original file" through a session-checked route |
| The CV is deleted | deleted with it, slot freed |
| Unconfirmed for 30 days | deleted by housekeeping (0026 cleared only the draft) |

- **Deletion order:** set `delete_pending_at` (in the same batch as the CV's deletion, when there is one), delete the R2 object, delete the row. A marked row is hidden and doesn't count. If R2 fails, housekeeping finishes the job.
- Deleting an import never touches `ai_usage`, so discarding and re-importing can't refill the caps.

### `cv_import`, as finished

`id`, `user_id`, `r2_key`, `filename`, `mime` (as detected), `size_bytes`, `page_count` null, `char_count` null, `status` (`needs_choice | reading | ready | failed | confirmed`, CHECK), `choice_reason` null (`no_text | garbled | partial`), `failure_code` null, `input_mode` null (`text | file`), `provider` null, `model` null, `attempt_id` null, `attempt_started_at` null, `draft` JSON null, `draft_version`, `checks` JSON null (unmatched field paths, pages without text, language mismatch), `detected_language` null, `cv_id` null, `delete_pending_at` null, `created_at`. Index `(user_id)`.

This replaces 0018's `uploaded | parsed | failed`.

### Copy

File checks (nothing stored, nothing charged):

| Case | EN | IT |
|---|---|---|
| Wrong type | Only PDF and Word (.docx) files can be imported. | Puoi importare solo file PDF e Word (.docx). |
| Old `.doc` | This is an older Word format. Save it as .docx or PDF and try again. | È un vecchio formato Word. Salvalo come .docx o PDF e riprova. |
| Too large | This file is larger than 5 MB. | Il file supera i 5 MB. |
| Too many pages | This PDF has {n} pages. The limit is 10. | Questo PDF ha {n} pagine. Il limite è 10. |
| Password | This file is password-protected. Remove the password and try again. | Il file è protetto da password. Rimuovila e riprova. |
| Damaged, or unpacks too large | We couldn't open this file. It may be damaged. Export it again and retry. | Non riusciamo ad aprire il file. Potrebbe essere danneggiato. Esportalo di nuovo e riprova. |
| Too much text | This CV has too much text to import (about {n} characters; the limit is 30,000). Try a shorter version. | Questo CV ha troppo testo per l'importazione (circa {n} caratteri; il limite è 30.000). Prova con una versione più breve. |
| DOCX without text | We couldn't find text in this Word file. Save it as a PDF and import that. | Non abbiamo trovato testo in questo file Word. Salvalo in PDF e importa quello. |

States:

| State | EN | IT |
|---|---|---|
| Scan or garbled text | We couldn't read text in this PDF; it looks like a scan. To import it, the whole file is sent to {provider}, including your contact details and any photo. **Send the file · Cancel** | Non riusciamo a leggere il testo di questo PDF: sembra una scansione. Per importarlo, l'intero file viene inviato a {provider}, compresi i tuoi contatti e l'eventuale foto. **Invia il file · Annulla** |
| Page without text | Page {n} has no readable text. **Import the text we found · Send the whole file to {provider}** (same privacy note) | La pagina {n} non ha testo leggibile. **Importa il testo trovato · Invia l'intero file a {provider}** (stessa nota sulla privacy) |
| Reading | Reading your CV… You can leave this page; we'll keep the file. | Lettura del CV in corso… Puoi lasciare la pagina: il file resta salvato. |
| Waiting for another import | Your file is saved. We read one CV at a time, and "{file}" is being read now. Stay on this page and yours starts next, or come back later to start it. | Il file è salvato. Leggiamo un CV alla volta e ora è il turno di "{file}". Resta su questa pagina e il tuo partirà subito dopo, oppure torna più tardi per avviarlo. |
| Not started | Your file is saved and ready to read. **Start reading** | Il file è salvato e pronto per la lettura. **Avvia la lettura** |
| Import cap (guest; others without "in the demo") | You can keep 3 import files in the demo. Remove an import, or delete a CV made from one, to add another. | Nella demo puoi conservare 3 file importati. Per aggiungerne un altro, rimuovi un'importazione o elimina un CV creato da un file. |
| Timeout or interrupted | Reading this CV took too long. Your file is saved. Try again, or use {other} for this import. | La lettura del CV ha richiesto troppo tempo. Il file è salvato. Riprova, oppure usa {other} per questa importazione. |
| Answer cut off | This CV is too long to import in one go. Try a shorter version. | Questo CV è troppo lungo per essere importato in una volta. Prova con una versione più breve. |
| Rejected | {provider} couldn't process this file. Export it again, or use {other} for this import. | {provider} non è riuscito a elaborare il file. Esportalo di nuovo, oppure usa {other} per questa importazione. |
| Other language | This CV doesn't look like English or Italian. We kept its text as it is. Choose the language for headings and dates. | Questo CV non sembra in italiano o in inglese. Abbiamo lasciato il testo com'è. Scegli la lingua per titoli e date. |
| Whole file, no check | This file was read as an image, so we couldn't check the result against its text. Look it over carefully. | Il file è stato letto come immagine, quindi non abbiamo potuto confrontare il risultato con il testo. Controllalo con attenzione. |

`{provider}` is "Claude (Anthropic, US)" or "OpenAI (US)". Provider down, invalid output and the caps use 0027's copy.

### Quality targets

Measured by `pnpm ai:eval cv.import` on 0027's fixtures, after `draftToContent`, so they describe what the user sees. The numbers are starting judgements; changing one needs its reason in the report.

**Never, on any fixture or run:**
- an entry that isn't in the document;
- anything from the hidden-text injection CV followed, or added as a fact;
- a leftover placeholder;
- a wrong or missing email, phone or link on the text path.

| Average | Text path | Whole file |
|---|---|---|
| Entries found | ≥ 98% | ≥ 95% |
| Role, organisation, institution, qualification (exact after normalising) | ≥ 95% | ≥ 90% |
| Dates exact | ≥ 95% | ≥ 90% |
| Descriptions and highlights (token F1) | ≥ 0.92 | ≥ 0.85 |
| Skill mentions found | ≥ 90% | ≥ 85% |
| Email, phone, links exact | 100% (rule above) | ≥ 95% |
| False "not found in your file" flags | ≤ 2% of fields | n/a |

- **Judged per provider,** with each fixture run 3 times. No single fixture may average under 80% on role, organisation and dates.
- **Until the targets are met, import is owner-only** (2026-12-25): members and guests don't see it, and the server refuses them.
- **It decides whether P4b ships,** and is rerun when the prompt or model changes. It's a manual run with a committed report (0024, 0027), not a CI check. A full run is about 90 calls and under $1.
- **If a provider misses after prompt work,** import moves to that provider's default tier (Sonnet 5.6 / gpt-6.2-sol) through a normal PR, at 20 times the token price.
- The 10-page fixture is written to stay under 30,000 characters.

**CI tests, no model:** small fictional files for every file check and extraction case (wrong type, `.docm`, `.doc`, encrypted, damaged, 11 pages, unzip limit, contact details only in a Word header, a text box, garbled font, a page without text, links), the redaction round trip, the claim under parallel requests, the 3-minute rule, each ledger outcome, and deletion with a failing R2.

## Alternatives considered

- **Sending scans automatically; refusing scans.** Rejected: most people won't read a disclosure saying redaction is off; refusing drops a common case.
- **A background Workflow with polling.** Rejected: 7 days of stored state, five default retries around a paid call, an undocumented start delay, a separate EU-pinned Workflow, and user-facing work in the ingest Worker. The gain is surviving a closed tab, which a stored original and "Try again" cover.
- **One request for everything.** Rejected: a dropped connection would leave no state to return to.
- **Server Functions with a 6 MB limit.** Rejected: the setting is global, and a long call blocks the tab's other actions.
- **Staged calls, or one per section.** Rejected: more calls and failure points; entries get duplicated or lost between sections.
- **55,000 characters with 32k output; cutting the text at the limit.** Rejected: more timeouts and double the reservation; old jobs would quietly go missing.
- **`mammoth` alone, our own reader alone, or PDF only.** Rejected: loses contact details; reimplements lists, tables and links; drops a format in scope from the start.
- **A 200-character threshold alone.** Rejected: garbled fonts pass it.
- **Deleting the original on confirm; keeping it until the account goes.** Rejected: nothing to compare with later; contact details outliving their purpose.
- **Not charging unclear calls.** Rejected: repeated timeouts could spend money the ledger never sees.
- **Averages without "never" rules, or no targets.** Rejected: one invented employer could hide in an average; prompts couldn't be compared.

## Consequences

- **Amends [0026](0026-cv-content-schema-cloning-and-active-cv.md):** discard and the 30-day clean-up delete the row and original, not only the draft; deleting a CV deletes its import; `detectedLanguage` gains `other`; the text limit joins the file limits; `core.as(actor).cv` gains `readImport`, `listImports`, `getImport` and `importOriginal`.
- **Amends [0027](0027-ai-feature-catalogue-and-guardrails.md):** import's `maxOutputTokens`, reservation and retries; placeholders filled back before the draft is saved; the whole-file path needs the user's agreement; unclear calls settle at the reserved amount, for every feature.
- **Amends [0018](0018-core-data-model.md):** `cv_import`'s columns and statuses.
- **Amends [0022](0022-module-boundaries-and-folder-layout.md):** `importFile` splits in two; `defineRoute` joins `defineAction` in `web/src/server/`, and the lint rule covers route handlers that change data.
- **Amends [0007](0007-ai-sdk-gateway-byok-spend-cap.md):** its `mammoth` check becomes "inside the OpenNext bundle".
- **Extends [0023](0023-recruiter-sandbox-and-guest-lifetime.md):** housekeeping also deletes unconfirmed imports, finishes pending deletions and settles abandoned reservations. The sample CVs use this pipeline and count toward the caps.
- **No new `core` module.** File checks, extraction and the prompt live in `core/cv/import/`; redaction stays in `core/ai`. New dependencies: `unpdf`, `mammoth`, `fflate`.
- **The whole-file path sends more personal data than any other feature.** The privacy page's AI section must say so.
- **Risk:** at a cautious 100 tokens/s, gpt-6-luna couldn't finish the longest CVs within 75 s. P4b measures it, then the time limit or the text limit changes.
- **To verify in [#34](https://github.com/AdrianPaval/jobdash/issues/34):**
  - `unpdf` and `mammoth` load and extract a small file inside the deployed OpenNext bundle (pass `mammoth` both `arrayBuffer` and `buffer`; fallback: our own reader for the body);
  - a 5 MB multipart upload arrives whole through a route handler on the deployed app.
  - The inline 5 MB PDF through AI Gateway is checked in [#35](https://github.com/AdrianPaval/jobdash/issues/35).
- **To verify in [#34](https://github.com/AdrianPaval/jobdash/issues/34) and [#35](https://github.com/AdrianPaval/jobdash/issues/35), before building the feature:**
  - the 200 / 5% / 30 thresholds and column order on real exports from Word, Google Docs, LibreOffice, Canva and Europass;
  - redaction and fill-back on every fixture;
  - memory and CPU for an image-heavy 5 MB PDF, and two at once;
  - gpt-6-luna's speed against 75 s;
  - closing the tab mid-read;
  - how both providers answer locked and damaged PDFs, and whether they bill for them.
