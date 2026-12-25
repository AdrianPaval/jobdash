Type: grilling
Status: resolved
Assignee: claude (session 2026-12-23)
Blocked by: 02, 05
Map: ../map.md

# Decide the skill extraction and normalization approach

## Question

Which taxonomy and extraction method (dictionary, LLM, hybrid) do we use for postings and CVs, when does it run (at ingestion vs on demand), and how are EN/IT synonyms unified?

ADR: [adr/0017-skill-extraction-and-normalization.md](../../adr/0017-skill-extraction-and-normalization.md)

## Answer

Resolved 2026-12-23 in a grilling session (two rounds). Every recommendation was accepted. The full design is in ADR 0017. In brief:

- **Taxonomy:** our own curated `skill` table, seeded from ESCO v1.2.1 subsets, O*NET Hot Technologies and a hand-curated tech list. Each skill has EN/IT labels, an optional ESCO URI and one coarse category, including spoken languages. ESCO's hierarchy is not imported. Attribution goes on the About page.
- **Synonyms:** one language-neutral alias table with a normalized match key. Ambiguous short aliases are left to the LLM. ESCO's IT labels and the LLM's English canonical names unify EN and IT without a translation step.
- **Pipeline (postings):** in the ingest Workflow, a free dictionary step runs right after sync, so postings get skills the same morning. Then one Haiku 5.5 batch covers new or changed dedup representatives. The Workflow sleeps and polls, merges the dictionary and LLM results, and records `method` and importance per skill. Embeddings (Vectorize) are deferred until the eval shows they're needed.
- **Model and budget:** extraction is pinned per task and doesn't follow the demo provider switch. `extractor_version` is stored per posting. Batch goes through the AI SDK's experimental batch functions, sent direct to the provider if AI Gateway can't proxy it. The ledger reserves cost before each batch and settles it afterwards. The daily budget defaults to $0.25, with newest postings first and overflow becoming dictionary-only after 7 days.
- **Review queue:** unmapped mentions seen ≥3 times appear on an owner admin page, where the owner maps, creates or ignores each one. Nothing is created automatically. After a taxonomy change, the dictionary step re-runs over open postings. LLM backfill is manual only. Closed postings stay frozen.
- **CVs:** skills are picked explicitly with EN/IT autocomplete. AI only proposes skills, on import or on request, and the user confirms them.
- **Eval:** about 50 EN + 50 IT labelled postings as repo fixtures. The dictionary stage runs in CI and the LLM stage on demand. Results go in the README.
- **New ticket:** [Decide relevancy and market-fit scoring](14-relevancy-and-market-fit-scoring.md), which graduated from the fog and is blocked by the domain model.
