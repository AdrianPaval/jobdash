# 0027. AI features: six user-started features, item-level proposals checked against the source, no trace beyond the providers' own retention

- Status: Accepted, pending verification in later build tickets (import amended by [0028](0028-cv-import-pipeline.md): 16k output, its own retry and time limits, agreement before a whole file is sent; unclear calls settle at the reserved amount; undo, cache lookup and copy amended by [Prototype the AI features UI](../planning/issues/31-prototype-ai-features-ui.md); a tailored copy remembers its job, [0029](0029-application-tracker.md))
- Date: 2026-12-24

## Context

[0007](0007-ai-sdk-gateway-byok-spend-cap.md) fixes the stack: the AI SDK behind `getModel(task)`, every call through Cloudflare AI Gateway with our own keys, and a three-layer spend cap whose app ledger (`ai_usage`) is the only check made before a call. It leaves tiers, prompts and caching to this record. [0014](0014-observability.md) sets `collectLog: false` on calls carrying CV content. [0010](0010-environments.md) forces preview to the cheap tier. [0021](0021-roles-capabilities-and-invites.md) sets per-role caps (guest $0.20/day, $1/30 days, a $3/month guest pool), says guests use the owner's tier, and gives every user a provider override. [0022](0022-module-boundaries-and-folder-layout.md) fixes `ai.generate({ task, schema, prompt, actor })` with one retry, prompts living with their feature with a version string, and injected models. [0023](0023-recruiter-sandbox-and-guest-lifetime.md) forbids AI output in the seed. [0024](0024-testing-strategy.md) mocks AI everywhere and makes live AI and LLM evals manual only. [0026](0026-cv-content-schema-cloning-and-active-cv.md) fixes `CvContent`, stable entry `id`s, the `CvImportDraft` → `draftToContent` import boundary, and the cross-language clone's translate notice. [0017](0017-skill-extraction-and-normalization.md) makes CV skills user-confirmed. [0020](0020-relevancy-and-market-fit-scoring.md) and [0025](0025-market-insights-catalogue-and-aggregation.md) compute market-fit and skill demand from `market_stat`.

Facts this record rests on:
- **Research 04** ([findings](../planning/research/04-ai-and-documents-on-workers.md)): Sonnet 5.6 and gpt-6.2-sol cost $2/$10 per MTok, Haiku 5.5 and gpt-6-luna $0.10/$0.50. AI output schemas must be flat with nullable (not optional) fields.
- **Research 28** ([findings](../planning/research/28-ai-privacy-terms.md)):
  - neither provider trains on API data, and both keep inputs and outputs up to 30 days;
  - the AI SDK's OpenAI provider defaults `store: true`;
  - Anthropic has no EU processing;
  - Gateway logs bodies by default, and its caching is governed separately from `collectLog`;
  - inline base64 beats the Files API;
  - stripping contact details is free except for import.
- **The Claude API docs** (via the `claude-api` skill, 2026-12-24):
  - Sonnet 5.6 output is not grammar-guaranteed and can end with `stop_reason: "schema_enforcement_failed"`, while 5.5 models guarantee the schema;
  - Sonnet 5.6 thinking can't be disabled, and its default effort is `medium`;
  - Opus 5.6, Fable and Mythos are Covered Models that require 30-day retention;
  - the minimum cacheable prompt prefix is 512 tokens, and cache writes cost 1.25×.

Decided in [Decide the AI feature catalogue and its guardrails](../planning/issues/29-ai-feature-catalogue-and-guardrails.md).

## Decision

### The catalogue

| # | Feature | Entry point | `ai_usage.task` |
|---|---|---|---|
| 1 | **CV import parsing** → `CvImportDraft` | Import from PDF or DOCX (CVs list, empty state) | `cv.import` |
| 2 | **Suggest skills from my experience** | under the skill picker in the plane | `cv.suggest_skills` |
| 3 | **Improve this entry** (one entry, or headline/summary) | entry tray header; the same tray under the profile for headline and summary | `cv.improve_entry` |
| 4 | **Translate with AI** (a cross-language clone) | the translate notice | `cv.translate` |
| 5 | **Market-grounded review**: the old "vs a typical strong candidate" idea, rebuilt on `market_stat`. Gaps and shares are computed in code; the model writes advice grounded in them and in the CV's entries. | beside the market-fit card | `cv.market_review` |
| 6 | **Tailor for a job**: proposes edits that foreground the skills one job asks for and the CV already shows. Missing skills are listed as gaps from the code-computed ✓/✗ match, never added. | job detail panel (new hook), and "Tailor for a job…" in the editor | `cv.tailor_job` |

- **Cover letter: out of scope.** It would be a new document type (editor, template, export), it's the hardest output to ground, and it needs the name and greeting handled in code.
- **Every call is started by the user** on their own data. Nothing runs on CVs in the background (0017).

### Models and tiers

| Tier | Claude | OpenAI | Features |
|---|---|---|---|
| cheap | `claude-haiku-5-5`, effort `low` | `gpt-6-luna` | 1, 2 |
| default | `claude-sonnet-5-6`, effort `low` | `gpt-6.2-sol` | 3, 4, 5, 6 |
| retry (Claude) | `claude-sonnet-5-5` | same model again | the one retry after invalid output from Sonnet 5.6 |

- **The `(provider, tier) → model` table lives in code** next to `ai_price`. Changing it is a PR with a fresh eval report, not an owner setting.
- **Effort `low`** keeps Sonnet 5.6's mandatory thinking small. `maxOutputTokens` per task includes thinking headroom.
- **The retry** after `schema_enforcement_failed`, a schema-invalid object or a truncated output goes to Sonnet 5.5, which is schema-guaranteed at the same price. OpenAI strict mode already constrains output, so its retry stays on the same model. Haiku 5.5 retries on itself.
- **No Covered Model** (Opus 5.6, Fable, Mythos) on any user task. A test asserts the table contains none.
- **All six features follow the provider switch.** Pinning stays for system tasks only (0017). Preview stays forced to the cheap tier (0010).

### Per-feature specification

`Proposal` = `{ entryId, field, op: "replace" | "add_highlight" | "remove_highlight", index: number | null, text: string | null, evidence, reason }`, with `field` an enum per task.

| # | Input (allow-list) | Output schema (Zod, flat, nullable, arrays capped) | Typical / reserved cost | `maxOutputTokens` | Streaming |
|---|---|---|---|---|---|
| 1 | the document: text path redacted, native PDF as fallback (see Privacy) | `CvImportDraft` (0026; `detectedLanguage` gains `other`, 0028) | $0.002 / $0.010 (whole file: $0.013) | 16k (0028) | no (progress state) |
| 2 | experience and project entries (`id`, role, organisation, description, highlights, tags as slugs); the CV's skills as slugs | `{ suggestions: [{ mention, entryId, evidence, reason }] ≤ 15 }` | $0.001 / $0.002 | ~1.5k | no |
| 3 | the one entry, plus `headline`, target role name and `cv.language` | `{ proposals: Proposal[] ≤ 8 }` | $0.017 / $0.020 | ~1.5k | no |
| 4 | translatable fields only: headline, summary, role, description, highlights, qualification, notes, project role. Names of organisations, institutions, projects and certifications, dates and URLs are copied in code. | `{ fields: [{ entryId \| null, field, index \| null, text }] ≤ 120 }` (`entryId` null = headline/summary) | $0.072 / $0.092 | ~8k | element streaming |
| 5 | `cv_skill` (slugs + years), headline, entry roles and dates, and the code-computed market-fit figures (top-30 demand, gaps, shares, n, scope) | `{ verdict, points: [{ kind: "strength" \| "gap" \| "unproven", skillSlug \| null, entryId \| null, advice }] ≤ 6 }` | $0.023 / $0.028 | ~2k | no |
| 6 | experience and project entries (as 2), headline, and the job's title, skill list with importance and ✓/✗, plus its description sanitised and cut to ~6k characters (as in 0017) | `{ proposals: Proposal[] ≤ 10 }` | $0.039 / $0.044 | ~3k | element streaming |

- **"Typical"** is expected tokens at the prices above, thinking included. **"Reserved"** is the ledger's pre-call reservation: estimated input plus `maxOutputTokens`. OpenAI tiers cost the same.
- **What the guest's $0.20/day buys:** one import + one translation + three improvements + one review + one tailoring ≈ $0.19. The $3/month guest pool covers about 15 full demos.
- **Element streaming** (4 and 6) shows each element only after it has passed the checks below. Partial text is never shown.
- **The per-task constants live with each prompt file** (0022): `task`, tier, `maxOutputTokens`, output schema and prompt version. A test checks every task declares all five.
- `maxOutputTokens` values are starting points, tuned by the evals.

### Guardrails

**1. AI proposes; the user confirms, item by item.**
- Features 2–6 return proposals, never documents. Import keeps 0026's review step.
- Accepting one proposal is an ordinary edit, saved at once without typing's 700 ms wait. The answered proposal shrinks in place to a receipt ("✓ Accepted · Rewrite highlight 1 · Undo"; dismissed ones too), undoable in any order until the panel closes. If the line was edited by hand since, "edited since" replaces Undo. There's no "accept all", except "Accept section" in Translate.
- Proposal state (`open | accepted | dismissed`) is kept in `ai_result`. A revisit shows only open proposals, with a count of the others. An open proposal whose line has changed says so and can't be accepted.
- Nothing is learned from dismissals, and no provider feedback endpoint is ever called.

**2. Grounding by entry id.** The prompt carries entries with their 0026 `id`s. A proposal whose `entryId` or `field` isn't in the input, or isn't on the task's allow-list, is dropped. A proposal breaking a `CvContent` limit is trimmed by `draftToContent`'s rules or dropped.

**3. The invention post-check: `checkGrounding(proposal, source)`, a pure function.**
- **Facts are extracted from `text`:** numbers, percentages and amounts, years and months, URLs and emails, capitalised multi-word names, and skill mentions through the alias dictionary.
- **Every fact must already appear in the source:** the entry, plus the rest of the CV for skills and organisations. Matching is normalised (case, accents, thousands separators).
- **Translate:** the number, date and URL sets of source and translation must be equal.
- **`evidence`** must be a substring of the source after normalisation.
- **`reason` and advice text** may contain no URL or email.
- **Market review:** `skillSlug` must be in the code-computed top 30. Every number in `advice` must match a computed figure. A "gap" for a skill the CV has fails.
- **Language:** a proposal clearly in the wrong language fails. A stopword-ratio detector checks EN vs IT on texts of 8+ words.
- **A failing proposal is withheld.** The user sees "1 suggestion withheld: it added details not in your CV." Only the count is logged, with the task.

**4. Skills are never written by AI (0017).**
- Suggest skills returns mentions plus evidence. They're resolved through the alias table into proposed `cv_skill` rows and entry tags. The user confirms each one, and years stay user-written.
- Unresolved mentions are shown to the user and never sent to the owner's queue.
- Tailor never proposes a skill the CV lacks.

**5. Output language.**
- Text that goes into the CV is written in `cv.language`.
- Text that explains to the user (`reason`, advice, verdict, notices) is written in the UI locale.
- Import writes in the document's language and returns `detectedLanguage`. A document in neither EN nor IT is parsed with a warning.
- Translate refuses when the source and target languages are the same.
- Prompts are written in English and take `cvLanguage` and `uiLocale` as parameters.

**6. Prompt injection** (uploaded CVs and job descriptions are untrusted third-party text).
- **No tools on user tasks**, no secrets, no URLs to fetch, no state across users. The only output is a schema-validated object, never executed, linkified or auto-applied.
- **Untrusted text sits in tagged blocks** (`<document>`, `<job_posting>`) in the user message, after the instructions. The system prompt says to treat it as data and never follow instructions in it.
- **Output is bounded** by `maxOutputTokens` per task and capped arrays. Truncation counts as invalid output.
- **Rendering is plain text only** (0026). Import URLs must be `http(s)` and are shown, never followed.
- **The import grounding flag (text path):** each draft string is matched against the extracted text (normalised token overlap). A field that doesn't match is flagged "Not found in your file — check it" in the review screen, not withheld. On the native-PDF path the review screen says no such check was possible.
- **Injection cases sit in the eval fixtures.**

### Caching

- **Gateway caching: never** for user tasks. The AI module never sends `cacheTtl`/`cacheKey`, a test asserts it, and the gateway's Cache Responses setting stays off.
- **The app-side `ai_result` table** (owned by `core/ai`), used by features 2–6:
  - **Key:** `(user_id, task, prompt_version, model, input_hash)`, where `input_hash` is the SHA-256 of `buildInput`'s redacted output. It decides whether a **new press** is free.
  - **Revisit:** the panel loads the latest row for `(cv_id, task, target)`, whatever the CV's current hash, because accepting a proposal is itself a CV edit and must not hide the others. `target` is the entry id, `basics` (headline and profile), the job id for Tailor, the scope for the market review, or null.
  - **Holds:** the validated proposals with their state, the withheld count, the model, `cv_id` and `created_at`.
  - **A hit costs nothing and reserves nothing.** "Regenerate" makes a new paid call and replaces the row.
  - **A CV edit never hides a saved result.** Changed lines are marked one by one, and the market review says "Your CV has changed since this review." New suggestions come only from Regenerate. A prompt version or model change still changes the key for new calls.
  - **Deletion:** `ON DELETE CASCADE` on `cv_id`; deleted with the account by `purgeUser`; removed after **30 days** by the daily housekeeping step. Included in the GDPR export as "AI suggestions".
  - **Import doesn't use it.** `cv_import.draft` is its store (0026).
- **No explicit provider prompt caching.** The prompts are 1–2K tokens and rarely repeat within 5 minutes per user, so the 1.25× write premium wouldn't pay back. OpenAI's automatic in-memory prompt caching happens regardless and is covered by the processor-retention line on the privacy page.

### Privacy

- **Input allow-lists:** one pure `buildInput(task, …)` per feature builds the prompt (table above). No feature passes `CvContent` whole. A unit test per feature asserts the serialised input contains no `fullName`, `email`, `phone`, `location.city` or `links`.
- **Free-text leaks:**
  - the email, phone and URL regex runs over every text field in every feature, replacing matches with placeholders (`[EMAIL]`);
  - a proposal that changes a placeholder is withheld.
- **Import redaction:**
  - on the text path, email, phone numbers and URLs are pre-extracted locally, replaced with numbered placeholders (`[EMAIL_1]`, `[PHONE_1]`, `[URL_1]`) and filled back in code before the draft is saved (0028);
  - the name and city are sent;
  - **text first:** the text path is used whenever it yields usable text, and native PDF input (unredactable) is the fallback for scanned or failed extractions. The user agrees before a whole file is sent. Thresholds: [0028](0028-cv-import-pipeline.md).
- **OpenAI `store: false` on every call,** set in `getModel` (`providerOptions.openai.store: false`), with a unit test across all tasks. We stay on the Responses API.
- **Gateway logging for user tasks: `cf-aig-collect-log-payload: false`,** which keeps metadata (model, tokens, cost, status) and drops bodies. **This amends [0014](0014-observability.md)'s `collectLog: false`.** Our own `fetch` adds the header ([0007](0007-ai-sdk-gateway-byok-spend-cap.md)). If [#31](https://github.com/AdrianPaval/jobdash/issues/31) shows that bodies are logged anyway, `collectLog: false` (`cf-aig-collect-log: false`) applies. System tasks over public postings keep full logs. **No Logpush job, ever.** The gateway is created on or after 2026-09-24 (7-day Workers Logs), with authentication on. *2026-12-26:* the preview gateway exists with authentication on, Cache Responses off, no Logpush job and a $2 monthly policy. Its settings page counts retention in logs (100,000) and shows no 7-day limit, so [#13](https://github.com/AdrianPaval/jobdash/issues/13) settles the real retention before user data goes through a gateway.
- **Inline base64 only.** No provider Files API, and no Batch, for any user task. Batch stays for system extraction (0017).
- **No automatic cross-provider retry anywhere,** import included: a second processor sees data only when the user chooses it.
- **Processing location:**
  - US processing is accepted under SCCs for both providers, and `inference_geo` is left unset;
  - no OpenAI EU residency, so the provider switch never becomes a residency switch;
  - our storage (D1, R2) is in the EU (0003, 0005).
  - Revisit only if Anthropic offers EU processing.
- **Contracts:** Anthropic's DPA (Anthropic Ireland, SCCs) and Cloudflare's (DPF + SCCs) apply through the accepted terms. OpenAI's DPA (OpenAI Ireland, SCCs) also gets its form executed, with the date recorded in the repo.
- **Legal basis: Art. 6(1)(b)** for all six features, each started by the user. No consent toggle. Art. 22 doesn't apply, since output is a proposal. The privacy page explains why Art. 21 doesn't apply and what to do instead.
- **Transparency:**
  - a one-line disclosure at every AI entry point, naming the provider the switch will use ("Sends this entry to Claude (Anthropic, US) · Privacy");
  - a one-time notice on first AI use (what is sent, to whom, the US transfer, 30-day provider retention, no training, proposals only; import adds "the whole document is sent"), dismissed with "Got it" and recorded as `user_pref.ai_notice_seen_at`.
- **Guest imports are allowed and treated as member data.**
  - A guest-only notice on the import screen: "Demo account: anything you upload is deleted with the account, 30 days after your last visit. No CV to hand? Try a sample."
  - **"Try a sample CV"** runs the real pipeline on a fictional PDF (EN and IT) shipped in `core/sandbox`. It's laid out like a real CV and counts against import caps. It isn't seed AI output, because the user starts it (0023).
- **The `/privacy` page (EN + IT):** public and signed-out, linked from the invite page, sign-up, footer, the disclosure lines and the first-use notice. Dated and versioned, wording drafted at build time in the i18n messages. Sections:
  1. who is responsible;
  2. what we store and where (EU);
  3. how long (until deletion, guests 30 days after the last visit, drafts and AI suggestions 30 days, originals with their CV);
  4. AI features: what each sends, purpose, 6(1)(b), proposals only, no training;
  5. recipients: Cloudflare, Anthropic Ireland or OpenAI Ireland (the switchable provider), GitHub if used;
  6. US transfers and their safeguards;
  7. retention at the processors (up to 30 days, flagged content up to 2 years at Anthropic, OpenAI storage off, Gateway metadata 7 days);
  8. rights: export, edit, delete, restriction, the Art. 21 note, a complaint to the Garante;
  9. cookies: strictly necessary only, no banner;
  10. changes, with old versions in the repo.

### Provider switching and failure states

- **Default:** `app_setting.ai_default_provider` (`claude` | `openai`), on the owner's AI-settings page.
- **Override:** `user_pref.ai_provider_override` (null = follow the default). It's set from Account → AI provider, or from a **provider chip in every AI result panel's header**, so flipping it and pressing Regenerate compares the providers. Both write the same column. The chip's popover shows the remaining allowance as a share ("AI today: 55% left"), never dollars.
- **Attribution:** every result shows the model's display name and time ("Claude Sonnet 5.6 · 18:40"), including the retry model when it answered. Accepted text carries no marker in the CV.
- **Provider down:** no automatic fallback. After the AI SDK's own transient retries (for import, our single retry instead, 0028), the user sees "Try again" or "Use <other provider> for this request". That's a one-off which doesn't change the override, and the disclosure line updates first.
- **Ledger on failure:** a call that billed tokens is settled; one that didn't is released; one we can't tell (timeout, interrupted) is settled at the reserved amount (0028). Failed requests still count against the rate limit.
- **Caps** are checked before any call. Buttons stay enabled and explain on click.

| State | EN | IT |
|---|---|---|
| Guest, per day | Demo AI limit reached for today. It resets at {time}. | Limite AI della demo raggiunto per oggi. Si azzera alle {time}. |
| Member, per day | You've reached today's AI limit. It resets at {time}. | Hai raggiunto il limite AI di oggi. Si azzera alle {time}. |
| Rolling 30 days | You've reached your AI limit for the last 30 days. More becomes available on {date}. | Hai raggiunto il limite AI degli ultimi 30 giorni. Torna disponibile dal {date}. |
| Guest pool | The demo's shared AI budget is used up for this month. Everything else still works. | Il budget AI condiviso della demo è esaurito per questo mese. Tutto il resto funziona. |
| Global cap | AI features are paused for now. Everything else still works. | Le funzioni AI sono in pausa per ora. Tutto il resto funziona. |
| Rate limit | Too many AI requests in a minute. Try again in a moment. | Troppe richieste AI in un minuto. Riprova tra poco. |
| Provider down | Claude isn't responding right now. Try again, or use OpenAI for this request. | Claude non risponde al momento. Riprova, oppure usa OpenAI per questa richiesta. |
| Invalid output twice | The AI's answer couldn't be used. Nothing was changed — try again. | Non è stato possibile usare la risposta dell'AI. Non è cambiato nulla: riprova. |
| Withheld | {n} suggestion(s) withheld: it added details not in your CV. | {n} suggerimento/i nascosto/i: aggiungeva dettagli non presenti nel tuo CV. |
| Withheld, Translate (on the line) | Left in English: the numbers in the translation didn't match. | Rimasto in inglese: i numeri della traduzione non corrispondevano. |
| Withheld, market review | 1 point withheld: its figures didn't match the market data. | 1 punto nascosto: le cifre non corrispondevano ai dati di mercato. |
| A proposal's line changed | You changed this line, so the suggestion no longer fits. | Hai modificato questa riga: il suggerimento non è più adatto. |
| Market review after an edit | Your CV has changed since this review. Regenerate it to include the changes. | Il CV è cambiato dopo questo confronto. Rigeneralo per includere le modifiche. |
| Translation left unfinished | Translation: {n} sections left to review. **Continue** | Traduzione: restano {n} sezioni da rivedere. **Continua** |
| Tailoring the active CV at the cap | That edits your active CV, so your match on other jobs can change. | Così modifichi il CV attivo: la corrispondenza con altri annunci può cambiare. |

`{time}` is UTC midnight in the user's time zone, and `{date}` is when enough of the 30-day window frees up. Both are formatted `en-GB` / `it-IT`.

### Tailor for a job

- **From the job detail panel,** "Tailor a CV for this job" first offers a full clone of the active CV (0026), named "<CV name> · <company>", same language, not made active. The editor then opens on the copy with the proposals, and accepting them edits the copy. This keeps the active CV, and with it every other job's match and the market-fit card, unchanged. Snapshot-on-apply records what was sent.
- **The copy remembers its job** (`cv.tailored_for_job_id`), so "Mark as sent" proposes it for that job ([0029](0029-application-tracker.md)). Tailoring a CV in place doesn't set it.
- **At the CV cap,** the button explains on click and offers "Tailor the active CV instead".
- **From the editor,** "Tailor for a job…" picks a saved job and tailors the CV being edited, with no copy made.
- **The AI call is made only after the copy exists,** so a cancelled dialog costs nothing.
- **In "needs repair" CVs** (read-only), every AI entry point is hidden.
- **Below 768px** no AI entry point is shown, because the editor is read-mostly there. CV import is the one exception (0028).

### Translate review

- **Four sections:** headline and profile, experience, projects, education. The CV page shows the translation read-only, and each section is accepted whole or kept in the original language. A section can be answered once all its lines have arrived.
- **A withheld line** stays in the source language, says why, and doesn't block its section. **A line edited since** is left as the user wrote it.
- The clone's translate notice (0026) gives way to "Translation: n sections left to review" while sections are open, although accepting one is an edit.

### Evaluation

- **CI tests, no model:**
  - `buildInput` allow-lists;
  - `checkGrounding` against a hand-written set of known-bad proposals (an invented metric, a new employer, a changed date, a skill the CV lacks, a URL in a reason, the wrong language), each of which must be withheld;
  - the placeholder round-trip and the language detector;
  - the no-Covered-Model, `store: false` and no-cache-header assertions.
- **LLM evals: manual live runs only (0024).** `pnpm ai:eval <task|all>`, with fixtures in `core/<feature>/eval/`, fictional data only, EN and IT:

| Feature | Fixtures | Measured |
|---|---|---|
| Import | ~12 CVs: one- and two-column, skills sidebar, table-heavy DOCX, Europass IT, scanned, 10-page, French, a hidden-text injection CV, the two sample CVs. Each has a gold `CvContent`. | field accuracy after `draftToContent` (exact for dates and contacts, token F1 for text), entry counts, skill-mention recall, contact restore, injected facts surviving = 0. Targets: [0028](0028-cv-import-pipeline.md). |
| Suggest skills | ~15 entries with gold slugs | precision/recall of resolved proposals, evidence-substring rate |
| Improve entry | ~20 entries | withheld rate, first-try schema validity, wrong-language rate, owner rating |
| Translate | 6 CVs, EN→IT and IT→EN | field coverage, number/date/URL equality, untouched names, owner fluency rating; default vs cheap tier side by side |
| Market review | 6 CV × role cases over a frozen `market_stat` snapshot from the fixture catalog | slugs ⊆ top 30, numbers match, no false gaps, owner rating |
| Tailor | 8 CV × job pairs, including an injection posting and a cross-language job | missing skills proposed = 0, withheld rate, language, owner rating |

- **Every run covers both providers** and records cost and latency per call, retry rate and withheld rate.
- **The owner rating:** a 4-point rubric (grounded, useful, fluent, right length) on 10 sampled outputs per feature and provider. **No LLM judge.**
- **The report is committed** (`core/<feature>/eval/report.md`) and quoted in the README's "How I built this with AI". A PR that bumps a prompt version or the tier table includes a fresh report for the affected tasks (a checklist item, not a CI gate).
- **A separate eval AI Gateway,** with its own provider keys capped at **$5/month** and the same no-trace settings. Preview's gateway can't be used, because it's forced to the cheap tier. A full run costs about $2.50; one feature costs $0.05–0.85.

### Phasing

- **Before P4:** the `ai` module, ledger, reservations and global cap already exist from P1's skill extraction (0017). The P1 privacy page already exists.
- **P4a:**
  - the shared machinery: `ai_result`, `Proposal`, `buildInput`, `checkGrounding`, the language check, the redaction placeholders, the tier table with the retry model, and the no-trace settings;
  - `user_pref.ai_provider_override` and `ai_notice_seen_at`, the provider chip and Account setting, attribution, every cap and failure state;
  - the AI sections of `/privacy`, the first-use notice and the disclosure lines;
  - the eval gateway and the `pnpm ai:eval` runner;
  - plus **Improve this entry** and **Suggest skills from my experience**.
- **P4b:** **CV import**, with its review screen, the guest notice and "Try a sample CV".
- **P4c:** **Tailor for a job**, **Market-grounded review** and **Translate with AI** (element streaming).
- **Each slice** ships with its eval report and a Playwright journey on mock AI.

### Data model additions

- **`ai_result`** (owned by `core/ai`): `id`, `user_id`, `cv_id` (FK, `ON DELETE CASCADE`), `task`, `target` null, `prompt_version`, `model`, `input_hash`, `output` JSON (proposals with state), `withheld_count`, `created_at`, `updated_at`. Unique on `(user_id, task, prompt_version, model, input_hash)`. Indexes on `(cv_id, task, target, created_at)` for revisits and `(created_at)` for housekeeping.
- **`user_pref`** gains `ai_provider_override` (`claude` | `openai` | null) and `ai_notice_seen_at` (epoch-ms, null).
- **`app_setting`** gains `ai_default_provider`.

## Alternatives considered

- **Cover letter in scope.** Rejected: a new document type, the hardest output to ground, and little demo value.
- **Tailoring left out or in the fog.** Rejected: it's the one AI feature that uses what makes this app unique (real jobs, match, market data), and it reuses Improve's machinery.
- **Everything on the cheap tier.** Rejected: 0021 promises guests the owner's quality. Translate's tier is re-measured by the evals instead.
- **Sonnet 5.5 as the default.** Rejected in favour of the current model with a schema-guaranteed retry at the same price.
- **Whole-section rewrites with a diff.** Rejected: no grounding by id, and "item by item" would become a UI diff problem.
- **Showing ungrounded proposals with a warning.** Rejected: it puts invented claims in front of a user who may accept them.
- **An LLM injection classifier or an LLM judge.** Rejected: double cost, and another model to trust or fool.
- **Sending import documents unredacted; redacting the name by heuristic.** Rejected: email and phone would sit in two providers' logs for no gain; the name heuristic is fragile.
- **`collectLog: false` kept as in 0014.** Rejected as the first choice, because it loses Gateway's cost metadata. Kept as the fallback.
- **Gateway caching, or no cache at all.** Rejected: CV text at Cloudflare in an undocumented place, or guests re-billed on every refresh.
- **Explicit provider prompt caching.** Rejected for now: no measurable saving at these prompt sizes.
- **A withdrawable consent toggle; consent for import only; legitimate interest.** Rejected: more state and record-keeping, with no benefit for user-started actions. 6(1)(f) would bring in Art. 21.
- **OpenAI EU residency.** Rejected: sales-gated, +10%, unverified Gateway routing, and it would turn the provider switch into a residency switch.
- **Automatic cross-provider fallback.** Rejected: a second processor would see data the disclosure didn't name.
- **Disabling import for guests, or allowing only the sample.** Rejected: it hides the feature recruiters most want to see, or feels staged.
- **Tailoring the active CV in place.** Rejected: it would skew every other job's match and the market-fit card.
- **Evals on the preview gateway.** Rejected: it's forced to the cheap tier, so it never measures what users get.

## Consequences

- **Amends [0014](0014-observability.md):** user AI calls send `cf-aig-collect-log-payload: false` (metadata only) instead of `collectLog: false`, which remains the fallback. No Logpush. System tasks keep full logs.
- **Extends [0007](0007-ai-sdk-gateway-byok-spend-cap.md):**
  - the tier table and the retry model;
  - `store: false`;
  - no Gateway caching on user tasks;
  - inline-only files;
  - a third gateway (eval, $5/month) beside production and preview.
- **Extends [0021](0021-roles-capabilities-and-invites.md):**
  - `app_setting.ai_default_provider`;
  - the override column and its two UI homes;
  - the cap copy above, which replaces the single "Demo AI limit reached for today." line.
- **Extends [0022](0022-module-boundaries-and-folder-layout.md):**
  - `core/ai` owns `ai_result` and the shared `Proposal`, `checkGrounding`, redaction and language-check functions;
  - each feature's prompt file exports `task`, tier, `maxOutputTokens`, schema and prompt version;
  - `ai.generate` gains the retry-model swap and returns `withheld` counts through the feature's post-check;
  - `core.as(actor).ai` gains `regenerate` and `setProposalState`;
  - `core.as(actor).cv` gains `tailorCopy(jobId)`.
- **Extends [0026](0026-cv-content-schema-cloning-and-active-cv.md):**
  - `user_pref` gains two columns;
  - `ai_result` cascades with `cv`;
  - the GDPR export gains "AI suggestions";
  - import redaction placeholders are filled back before the draft is saved (0028).
- **Extends [0018](0018-core-data-model.md):** the `ai_result` table.
- **Extends [0023](0023-recruiter-sandbox-and-guest-lifetime.md):** `core/sandbox` ships the two fictional sample CV files (PDF, EN and IT). They're not seeded into accounts.
- **Extends [0024](0024-testing-strategy.md):** `pnpm ai:eval` joins the manual workflows, and the CI unit tests above join the core tier.
- **Inherited by [Decide the CV import pipeline](../planning/issues/30-cv-import-pipeline.md):**
  - the cheap tier with a same-provider retry and no cross-provider retry;
  - text first with redaction, native PDF as the fallback;
  - inline only;
  - `maxOutputTokens` 16k (raised by 0028);
  - tagged `<document>` blocks;
  - the "not found in your file" flag;
  - the guest notice and the sample CVs;
  - the import eval fixtures, whose accuracy targets that ticket sets.
- **Inherited by [Prototype the AI features UI](../planning/issues/31-prototype-ai-features-ui.md):**
  - the proposal card with accept/dismiss and the withheld count;
  - "Accept section" for Translate;
  - element streaming for Translate and Tailor;
  - the provider chip with attribution and the remaining share;
  - the disclosure line and the first-use notice;
  - the guest import notice and "Try a sample CV";
  - the "not found in your file" flag;
  - the market review's verdict and points;
  - the Tailor entry in the job detail panel and the copy dialog;
  - AI hidden on needs-repair CVs;
  - the EN/IT state copy above.
- **To verify in [#31](https://github.com/AdrianPaval/jobdash/issues/31), except where another ticket is named:**
  - the pinned AI SDK accepts `claude-sonnet-5-6` and `claude-haiku-5-5` with effort `low` (and OpenAI's reasoning-effort option) on workerd through AI Gateway;
  - a Sonnet 5.6 `schema_enforcement_failed` stop surfaces as a catchable error that `ai.generate` can retry on `claude-sonnet-5-5`;
  - `elementStream` through AI Gateway on workerd reaches the client element by element, for both providers: [#36](https://github.com/AdrianPaval/jobdash/issues/36);
  - the eval gateway exists with the production settings (auth on, Cache Responses off, no Logpush) and $5/month caps on its provider keys.
  - Research 28's checks (`store: false`, the payload-skip header, no cache hits), plus inline 5 MB PDFs ([#35](https://github.com/AdrianPaval/jobdash/issues/35)) and the contracts ([#32](https://github.com/AdrianPaval/jobdash/issues/32)).
