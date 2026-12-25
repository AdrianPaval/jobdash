Type: grilling
Status: resolved
Assignee: claude (session 2026-12-24, CV import pipeline)
Blocked by: 29
Map: ../map.md

# Decide the CV import pipeline

## Question

How does an uploaded PDF or DOCX become a `CvImportDraft` ([0026](../../adr/0026-cv-content-schema-cloning-and-active-cv.md)), reliably and within the caps?

Fixed inputs:
- private EU R2 originals ([0005](../../adr/0005-private-r2-for-cv-files.md));
- research 04 §7: native PDF input, or `unpdf` (PDF) / `mammoth` (DOCX, unverified on workerd) text, with a ~200-character threshold for falling back to the PDF itself;
- ADR 0026: ≤ 5 MB, ≤ 10 pages, checked before any AI call; the draft held in `cv_import` until confirmed; import always creates a new CV; `draftToContent` normalises dates, trims to limits and resolves skill mentions;
- [Decide the AI feature catalogue and its guardrails](29-ai-feature-catalogue-and-guardrails.md) for the model tier, grounding, injection handling and privacy rules.
- [Research: privacy terms for sending CVs to AI providers](28-research-ai-privacy-terms.md) ([findings](../research/28-ai-privacy-terms.md) §5, §7):
  - Send PDFs **inline (base64)**, not through a provider Files API. Both Files APIs keep the file until deleted, aren't ZDR-eligible, and would add a deletion path to `purgeUser`. The import cap (≤ 5 MB) sits well inside the inline limits (Anthropic 128 MB per request; OpenAI 50 MB). The AI SDK sends a `file` part inline by default.
  - Whether AI Gateway accepts a ≈ 6.7 MB base64 body is a Phase 0 check.
  - Contact redaction is possible only on the text path (regex for email, phone and URLs, filled back into `CvImportDraft.basics`). The native-PDF path can't redact, so the extraction branch is also a privacy choice.
  - A retry with the other provider means a second processor sees the document.
  - A Gateway-cached import response would hold the draft's contact details.

**Settled by [Decide the AI feature catalogue and its guardrails](29-ai-feature-catalogue-and-guardrails.md)** ([ADR 0027](../../adr/0027-ai-feature-catalogue-and-guardrails.md)). Build against these, don't re-decide them:
- **Model:**
  - cheap tier (`claude-haiku-5-5` at effort `low` / `gpt-6-luna`), following the provider switch, `ai_usage.task = "cv.import"`, `maxOutputTokens` ~6k (tune by eval);
  - typical cost ≈ $0.002, reservation ≈ $0.007.
- **Retry:**
  - one automatic retry, on the **same provider** (Haiku → Haiku, Luna → Luna);
  - **no automatic cross-provider retry**: a second processor sees the document only if the user picks "Use <other provider> for this request" on the provider-down state.
  - The billed/unbilled settle-or-release rule applies.
- **Privacy:**
  - **text first** whenever extraction yields usable text, with native PDF input as the fallback for scanned or failed extractions (the thresholds are yours);
  - on the text path, email, phone numbers and URLs are pre-extracted by regex and replaced with `[EMAIL_1]` / `[PHONE_1]` / `[URL_1]`, and `draftToContent` fills them back. The name and city are sent;
  - **inline base64 only**, with no Files API and no Batch;
  - OpenAI `store: false`;
  - Gateway logs metadata only (`cf-aig-collect-log-payload: false`, fallback `collectLog: false`);
  - never Gateway caching. `cv_import.draft` is the only store, and `ai_result` isn't used for import.
- **Injection:**
  - extracted text goes in a tagged `<document>` block after the instructions, with no tools;
  - on the text path, every draft string is matched against the extracted text, and misses are flagged "Not found in your file — check it" in the review screen (flagged, not withheld);
  - on the native path, the review says no such check was possible.
- **Language:** the draft is written in the document's own language, with `detectedLanguage` returned. A CV in neither EN nor IT is parsed with a warning.
- **Guests:** import is allowed and treated as member data, with a guest notice. **"Try a sample CV"** runs this pipeline on fictional EN/IT PDFs shipped in `core/sandbox` (laid out like real CVs, two columns with a skills sidebar), and counts against the import caps.
- **Quality:**
  - the import eval fixtures are fixed in ADR 0027 (~12 fictional CVs including scanned, 10-page, French and a hidden-text injection CV, plus the sample CVs, each with a gold `CvContent`, both providers, manual `pnpm ai:eval cv.import`, on the $5 eval gateway);
  - this ticket sets the **field-level accuracy targets**.
- **Phasing:** import ships in **P4b**, after P4a has built the shared AI foundation (redaction placeholders, provider chip, failure states, first-use notice, disclosure line).

The answer should cover:
- **Extraction branch:** text first or native PDF first, per file type. Scanned or image-only PDFs. Where `mammoth` runs if workerd fails (browser before upload?). Page counting.
- **Validation of the file:** MIME sniffing versus the extension, rejection of encrypted or malformed files, and the error copy.
- **The call:** a single structured call or a staged one (sections, then skills); language detection; output size limits; timeouts on workerd; synchronous request versus a background Workflow step with polling.
- **Failure handling:** a retry with the other provider or model (research 04 §2); `cv_import.status` transitions (uploaded → parsed | failed); what the user sees; whether a failed call is charged against caps.
- **Quality:**
  - a labelled fixture set of EN and IT CVs (fictional, varied layouts, one scanned);
  - field-level accuracy targets for `draftToContent`'s output;
  - how it is run ([0024](../../adr/0024-testing-strategy.md): manual live runs).
- **Phase 0 or P4 spikes:** `unpdf` and `mammoth` on workerd, and native PDF input through AI Gateway.

Output: an ADR, plus any Phase 0 checks.

## Answer

Resolved 2026-12-24 by grilling with the owner, who accepted every recommendation (12 questions, asked one at a time). Full record: [ADR 0028](../../adr/0028-cv-import-pipeline.md). Platform facts: [research 30](../research/30-cv-files-on-workerd.md). Claude facts came from the `claude-api` skill and Anthropic's docs.

- **Flow:** two requests while the user waits (upload, then read), with the `cv_import` row as the source of truth. No Workflow. An attempt counts as interrupted after 3 minutes, and "Try again" uses the stored original.
- **File checks:** by content, not extension, on the server, before anything is stored. Refused: `.doc`, `.docm`, `.dotx`, password-protected and damaged files, over 5 MB, over 10 PDF pages, over 30,000 characters. EN/IT copy for each.
- **PDF:** `unpdf` text plus link addresses. Under 200 readable characters or over 5% garbage, the user chooses whether to send the whole file. If only some pages lack text, they can also import the text found.
- **DOCX:** `mammoth` for the body, plus our own reader for the headers, footers and text boxes it drops. Pages can't be counted, so the text limit applies.
- **Whole-file path:** only after the user agrees, for one provider and one attempt.
- **Call:** one structured call, 16k output tokens (was ~6k), 75 s per attempt, at most one retry, made only by our code. `detectedLanguage` gains `other`.
- **States:** `needs_choice`, `reading`, `ready`, `failed`, `confirmed`.
- **Charging:** billed calls are charged and unbilled ones aren't. Timeouts and interrupted calls are charged at the reserved amount (about $0.01).
- **Originals:** kept only while an import or its CV needs them. Discard deletes at once and frees the slot; unconfirmed imports go after 30 days.
- **Quality:** four "never" rules plus average targets per field, judged per provider over three runs per fixture. They decide whether P4b ships.
- **Phase 0 checks added:** `unpdf` and `mammoth` inside the OpenNext bundle; a 5 MB upload arriving whole through a route handler. Six more checks wait for P4b.

**Settled while writing up, not asked:**
- The read request is also a route handler, not only the upload. Next.js sends Server Functions one at a time per tab, so a long read would block autosave.
- Placeholders are filled back before the draft is saved, not in `draftToContent`, because the placeholder map is never stored.
- The one-retry limit is shared by "provider down" and "invalid output".
