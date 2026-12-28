# 0017. Skills: curated taxonomy, dictionary + batch LLM extraction, one alias table for EN/IT

- Status: Accepted, pending verification in later build tickets (2026-12-27: the LLM step is postponed and the dictionary's result is final until then, see Built; 2026-12-25: the eval set is rewritten text, per [Decide the final phased ticket breakdown](../planning/issues/35-final-phased-breakdown.md))
- Date: 2026-12-23

## Context

Postings and CVs need skills mapped to one shared vocabulary, in English and Italian. Insights, match highlighting, market-fit scoring and the "apply next" list all depend on it. [0016](0016-daily-ingestion-sync-design.md) hands off postings with `skills_status = pending` and makes no AI calls during ingest. [0007](0007-ai-sdk-gateway-byok-spend-cap.md) fixes the AI stack and the spend cap. Research facts:

- ESCO is free with attribution, has EN and IT labels, and is thin on tech tools.
- Lightcast is not usable for this project.
- Published skill extraction scores around F1 0.5.
- Cheap batch LLM extraction costs about $0.14–0.36 per 1k postings.

Source: [research 05](../planning/research/05-skill-extraction-taxonomy.md). Also checked 2026-12-23: AI SDK v7 has *experimental* batch functions (Anthropic Message Batches; OpenAI only via the Responses API), per https://ai-sdk.dev/docs/ai-sdk-core/batch. No Cloudflare documentation confirms that AI Gateway proxies batch endpoints. Decided in [Decide the skill extraction and normalization approach](../planning/issues/08-skill-normalization.md).

## Decision

### Taxonomy
- **Our own curated `skill` table**, a few hundred to ~1.5k skills. It is seeded from:
  - the relevant ESCO v1.2.1 subsets (ICT skills/knowledge, languages, transversal);
  - O*NET Hot Technologies;
  - a hand-curated tech list.
- Each skill has `label_en`, `label_it`, an optional `esco_uri` and one **category** from a fixed enum: programming language, framework/library, cloud/platform, database, tool, practice/methodology, domain knowledge, soft skill, spoken language. ESCO's hierarchy is not imported.
- The taxonomy carries a version, including the ESCO version it was seeded from.
- **Built without ESCO** (2026-12-28, the owner's decision): the first lists and their Italian names are written by us and checked against O*NET 31.1. So no `esco_uri` is filled, no alias has the origin `esco`, and the version names no ESCO release. ESCO can still be merged later as a change of the taxonomy.
- The Data sources page shows the attributions (2026-12-27; About doesn't exist yet. The ESCO one comes with its data): "This service uses the ESCO classification of the European Commission" (marked as modified) and USDOL/ETA O*NET (CC BY 4.0).

### EN/IT synonyms: one alias table
- `skill_alias`: alias → skill_id, with `lang` (en | it | null) and `origin` (esco | onet | curated | owner).
- **Match key:** lowercase, diacritics stripped, punctuation and whitespace collapsed ("Node.js", "NodeJS" and "node js" all become `nodejs`). `#`, `++` and the dot of ".NET" stay (2026-12-27): without them C, C# and C++ would be one skill, and .NET the word "net".
- Italian inflections are covered by plural and variant aliases plus the LLM. No stemmer.
- **Ambiguous short aliases** (Go, R, C, Swift, SAP, Spring…) are flagged. The dictionary skips them and only the LLM resolves them.
- Unification happens in two places: ESCO IT labels in the alias table, and English `canonical_en` from the LLM. There is no translation step.
- The UI shows the label in its current locale, falling back to English.

### Posting extraction (inside the ingest Workflow)
1. **Dictionary step**, right after sync. It runs over every `pending` posting, is free and deterministic, and sets `skills_status = dictionary`. Postings are searchable with skills the same morning.
2. **LLM batch step.** It covers every new or `content_hash`-changed posting, one representative per dedup group.
   - Input is the sanitized title + description, truncated to ~6k characters, under a fixed prompt.
   - Output, validated by Zod with one retry: `[{ mention, canonical_en, type, importance: required|preferred|unspecified, years: number|null }]`.
3. **Sleep and poll** with `step.sleep`, every 30 min for up to 24 h. Then apply the results and set `skills_status = done`.
4. **Merge:** the final set is the union of dictionary and LLM hits. Importance comes from the LLM, else `unspecified`. Each posting-skill row records `method` (dict | llm | both) and the mention text.
5. Any `canonical_en` that isn't found through the alias lookup becomes an **unmapped mention**.

### Model, batch and budget
- `getModel(task)` has a **per-task setting**. **Extraction is pinned to Claude Haiku 5.5 on batch**, with gpt-6-luna as the alternative. The OpenAI/Claude demo switch applies to user-facing tasks only.
- Each posting stores `extractor_version` (model + prompt version).
- **Batch goes through the AI SDK's experimental batch functions**, with `ai` pinned.
  - If batch calls don't pass through AI Gateway, extraction batches go straight to the provider with our own key. The provider hard cap and the app ledger still apply.
  - If batch is unusable, fall back to standard calls in small chunks.
- **Spend control:**
  - The app ledger reserves the estimated cost before submitting and settles to actual usage afterwards.
  - A **daily extraction budget**, default $0.25 and configurable, sits inside the overall AI cap.
  - When the budget runs out, the newest postings go first. The rest carry over for up to 7 days, then become `llm_skipped` (dictionary-only).

### Embeddings: deferred
- No Vectorize or bge-m3 for now. Add an embedding-linking stage only if the eval set shows a high unmapped rate.

### Review queue
- Unmapped mentions are stored with counts and example postings. An owner-only admin page, next to ingestion health, lists those seen ≥3 times.
- For each one the owner can **map it** to an existing skill (adds an alias), **create a skill**, or **ignore it** (stoplist). Nothing is created automatically.

### Re-extraction
- After a taxonomy change, the next nightly run re-runs the free dictionary step over **open** postings.
- LLM re-extraction happens only through a manual admin backfill over open postings, within budget.
- Closed postings keep their skills frozen.

### CVs
- CV skills are **chosen explicitly** in the editor, with autocomplete over EN+IT labels and aliases.
- AI extraction runs only on demand (CV import, "suggest skills from my experience"). It proposes skills and the user confirms each one. No background extraction runs on CVs.

### Evaluation
- About 50 EN + 50 IT hand-labelled postings are kept as repo fixtures (skill IDs + importance).
  - The repo is public, so each one is a **rewrite** of a real posting: the skill wording is kept exactly, and company, product and all other text are fictional.
  - An agent drafts the labels and **the owner checks every one**, because a Claude model also does the extraction.
    (2026-12-28: for the first baseline the owner checked a small sample and accepted the rest unchecked. The first scores are only as good as those drafts, and a corrected label means a new baseline.)
  - The LLM stage can also run by hand on a private, git-ignored set of real postings. Only its scores go in the report.
- A script reports precision and recall per stage and per `extractor_version`.
- The dictionary stage runs in CI. The LLM stage runs on demand.
- Results are published in the README's "How I built this with AI" section.

## Alternatives considered

- **ESCO as the ID space (all 13.9k skills).** Rejected: weak on tech tools, too large to curate, and costly to index.
- **Purely custom taxonomy.** Rejected: loses free Italian labels and an EU-standard cross-reference.
- **Three stages from day one (dictionary → LLM → embeddings).** Deferred: Vectorize adds a binding and index whose value is unmeasured.
- **LLM only** or **dictionary only.** Rejected: LLM only wastes the free precise hits; dictionary only has no importance flags and weak recall.
- **Skipping the LLM when the dictionary finds enough skills.** Rejected: only the LLM gives the required/preferred split that scoring needs.
- **Extraction following the runtime provider switch.** Rejected: flipping models would add noise to trend data.
- **Background extraction on CVs.** Rejected: user-confirmed skills are more reliable, and CVs are few.

## Consequences

- Exact tables (`skill`, `skill_alias`, `posting_skill`, `unmapped_mention`, CV skill rows) are set in [Decide the core domain model and glossary](../planning/issues/09-domain-model.md). Settled in [0018](0018-core-data-model.md) as `job_skill` (on the canonical job) and `unmapped_term` (shared with roles); the LLM output also gains `role` and `seniority`.
- Scoring weights (importance, category down-weighting, `years`) belong to [Decide relevancy and market-fit scoring](../planning/issues/14-relevancy-and-market-fit-scoring.md).
- CV import and "suggest skills" prompts belong to the AI-features design.
- Build-time tasks:
  - download ESCO (the form needs an email);
  - curate the seed list;
  - label the eval set.
- **To verify in [#4](https://github.com/AdrianPaval/jobdash/issues/4), still open:** a batch with `claude-haiku-5-5`, the pinned model.

## Built (2026-12-27, [#10](https://github.com/AdrianPaval/jobdash/issues/10))

- **The LLM step is postponed ([#13](https://github.com/AdrianPaval/jobdash/issues/13)), so the dictionary's result is complete by itself.** `dictionary` is a final status and nothing waits for AI. Until [#13](https://github.com/AdrianPaval/jobdash/issues/13):
  - an ambiguous name alone ("Go", "R") is missed, and only its clear forms count ("Golang", "Spring Boot", "Microsoft Excel");
  - every skill is `unspecified`: nothing is marked required;
  - a title that names no known role leaves the role empty.
- **Room for it:** the CHECK constraints already allow the values of the LLM step, because SQLite can't widen one without rebuilding the table. Nothing writes them. `years`, `extractor_version` and `skills_pending_since` come with [#13](https://github.com/AdrianPaval/jobdash/issues/13).
- **Words are joined only where a name has a break.** "node js" is Node.js, but "as an a…" isn't Asana. So the lists write a name with all its breaks. A name never crosses a comma, a sentence or a line, and the longest one wins. So a name that says two skills ("Java Spring", "English and Italian") stands in both lines, marked `&`. A name of two letters counts only in capitals: "BI", not "bi-weekly".
- **A company's own name isn't a skill of its jobs.**
- **The lists** are `packages/db/seed/skills.ts` and `roles.ts`, one line per entry. `pnpm taxonomy:migrate` writes the migration, and a test compares the database with the lists. An entry that is gone is retired, never deleted. Names with the origin `owner` survive a new version.
- **A job that closes before its first reading is read once,** and then stays as it is. The same goes for one whose text changed just before it closed: its skills should fit the text it shows.
- **The eval set isn't used to write the lists.** Its 100 originals were picked before the lists were written, and a miss in it is no reason to add a name: the scores would only flatter us.
- **The eval set's labels are skills only.** Importance joins them with [#13](https://github.com/AdrianPaval/jobdash/issues/13).

## Verified (2026-12-26)

- **The AI SDK's batch works on workerd for OpenAI, and passes through AI Gateway: yes.** The preview ingest Workflow sent four fictional postings (two English, two Italian) to `gpt-6-luna`. The batch was ready in about 2 minutes, all four answers named the expected skill, and it cost $0.0001. Neither fallback is needed for OpenAI.
- **It stays as a manual check:** `pnpm check:ai`, or the "AI check" workflow on GitHub. Run it again before changing the pinned `ai` version.
- **Submitting a batch isn't idempotent.** The step that submits must not retry, or the batch can be paid twice. If its result is unknown, keep the full reservation.
- **The batch's ID, version and provider are plain JSON,** so they are the step's result and survive the sleep. Usage comes per item: settle on the sum.
- **A schema mismatch isn't a failed item:** its status is `succeeded` and `outputError` is set.
- **A reservation made before a sleep is settled correctly after it: yes,** in a deployed throwaway Workflow. Six runs asked for 30 each under a cap of 100: three got in and three were refused. Every step was made to fail once after its write, and the Worker was redeployed during the 90-second sleep. Each reservation settled exactly once: two at the real cost, and one, with an unknown cost, at the reserved amount.
- **What makes it exact:** a reservation ID fixed by the run, the cap checked inside the `INSERT … SELECT … ON CONFLICT DO NOTHING`, the row read back to tell "refused" from "already reserved", and `UPDATE … WHERE status = 'reserved'`. [#13](https://github.com/AdrianPaval/jobdash/issues/13) builds the real ledger this way.
