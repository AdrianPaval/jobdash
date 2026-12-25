Type: research
Status: resolved
Blocked by:
Map: ../map.md

# Research: Skill extraction and skill taxonomy for job postings and CVs

## Question

How can skills be extracted from job postings and CVs and normalized to a shared vocabulary, in English and Italian, cheaply enough for daily ingestion? Cover: taxonomies (ESCO — EU, multilingual incl. Italian, API/downloads/licence; O*NET; Lightcast Open Skills; others), dictionary/alias matching vs LLM extraction vs hybrid, cost per 1k postings for LLM extraction, accuracy trade-offs, and how normalized skills enable market-fit scoring and trend insights.

Findings: [research/05-skill-extraction-taxonomy.md](../research/05-skill-extraction-taxonomy.md)

## Answer

- Use ESCO v1.2.1 as the canonical skill IDs. It is free for any purpose with an attribution line, has EN and IT labels (28 languages), about 13.9k skills, and CSV downloads to load into D1. Add a small custom tech-tool list, seeded from O*NET Hot Technologies (CC BY 4.0, English only).
- Drop Lightcast Open Skills. Free access is for approved nonprofits only, 50 extraction calls a month, not for production.
- Extract in three stages: (1) a free alias matcher over ESCO EN+IT labels; (2) a cheap LLM pass on de-duplicated postings through the Batch API (Claude Haiku 5.5 or gpt-6-luna, $0.10/$0.50 per MTok); (3) link unmatched mentions to ESCO with bge-m3 embeddings in Vectorize, caching each mapping in D1.
- LLM cost is about $0.14–0.36 per 1k postings, so about $0.6–32/month for 150–3k postings/day. Batch, de-duplication and only sending postings the matcher handles poorly keep it under about $5. Embedding and vector costs are cents with the cache.
- Published research puts accuracy around F1 0.5, so build a small EN/IT eval set and a review queue for unknown skills. Weighted ESCO-ID sets drive the trend counts, match/fit scores and the ranked gap/apply to-do list.
- Findings: [research/05-skill-extraction-taxonomy.md](../research/05-skill-extraction-taxonomy.md)
