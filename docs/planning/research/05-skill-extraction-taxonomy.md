# Research 05: Skill extraction and skill taxonomy (EN + IT)

Researched 2026-12-22. Ticket: [../issues/05-skill-extraction-taxonomy.md](../issues/05-skill-extraction-taxonomy.md)

## Summary and recommendation

- **Taxonomy: use ESCO v1.2.1 as the canonical skill ID space, plus a small custom "tech tools" extension.** ESCO is free for any purpose with an attribution line, ships EN and IT labels (28 languages) as CSV/JSON-LD downloads, and has about 13.9k skills with preferred, alternative and hidden labels made for text mining. O*NET (CC BY 4.0) is English/Spanish only and is organised around US occupations. Use it as a source of tech-tool aliases ("Hot Technologies"), not as the main ID space. Lightcast Open Skills (34k+ skills) is free only for approved nonprofits, capped at 50 extraction calls a month and not meant for production. For-profit use needs a commercial contract, so drop it.
- **Extraction: hybrid, run in three stages.**
  1. A deterministic alias/dictionary matcher in the Worker over ESCO EN+IT labels and the custom tech list. Cost: $0.
  2. A cheap LLM pass on de-duplicated new postings through the Batch API: **Claude Haiku 5.5 or OpenAI gpt-6-luna**, both $0.10 in / $0.50 out per MTok. It extracts skill mentions with required/nice-to-have flags and an English canonical name as structured JSON.
  3. Unmatched mentions are resolved to ESCO by multilingual embeddings (Workers AI `bge-m3` + Vectorize). Mention-to-skill mappings are cached in D1, so each distinct string is embedded only once.
- **Cost:** about **$0.14–0.36 per 1k postings** for the LLM pass on Haiku 5.5 or gpt-6-luna (batch vs. standard, before and after the tokenizer allowance). That is **about $0.60–$32/month for 150–3k de-duplicated postings/day**. The top of that range comes only from running every posting at standard price; batch puts 3k/day at about $13–16/month. To stay inside a few dollars: de-duplicate first, skip the LLM when the dictionary pass finds enough skills, use batch, or sample. Embedding and vector costs are negligible if mappings are cached (see estimates).
- **CVs** are low volume, a handful in total, so use a stronger model (Sonnet 5.6 / gpt-6.1-terra) plus human confirmation in the UI.
- **Accuracy:** published research says skill extraction and linking are still hard, with F1 around 0.5 on benchmarks. Plain LLM prompting does not clearly beat supervised or embedding methods. Plan for a small hand-labelled eval set of about 50 EN + 50 IT postings, and keep a review queue for unknown skills.

## 1. Taxonomies

### ESCO (European Commission) — recommended backbone
- **Size and version:** 3,039 occupations and 13,939 skills. Current version is v1.2.1, updated 10/12/2025. Source: https://esco.ec.europa.eu/en/about-esco/what-esco. Other ESCO pages give about 13.5k, so counts differ between pages. Source: https://esco.ec.europa.eu/en/about-esco/escopedia/escopedia/skills-pillar
- **Languages:** 28, including Italian. Source: https://esco.ec.europa.eu/en/about-esco/what-esco
- **Labels:** each concept has one preferred term per language, plus non-preferred terms (synonyms, spelling variants, abbreviations) and "hidden terms" meant for indexing and text mining. Source: ESCO handbook, https://esco.ec.europa.eu/system/files/2021-07/Handbook.pdf. These labels are what an alias matcher needs.
- **Skill types and reusability:** the skills pillar separates skill/competence concepts from knowledge concepts. It has four reusability levels, from transversal to occupation-specific. Source: Handbook (same URL). Reusability is useful for weighting, for example down-weighting transversal skills in fit scores.
- **Gap: modern tech tools.** Product names such as frameworks and cloud services are thin. A Nov 2025 Member States working group note on ESCO v2.0 says software product names will be added as alternative or hidden labels. Source: https://esco.ec.europa.eu/system/files/2025-12/MSWG%20November%202025%20Towards%20ESCOv2.0_Final.pdf. **Unverified:** I could not decode the PDF and saw only a search-engine snippet. The v2.0 release date is unknown. Hence the custom tech extension.
- **Download:** RDF, TTL, ODS, CSV, XML and JSON-LD, in one, several or all languages, free of charge. You must accept a statement and give an email address, and the link arrives by email. Source: https://esco.ec.europa.eu/en/use-esco/download
- **API:** a public web-service API and a downloadable "Local API". The local API is "provided for reference only and will be replaced shortly". Source: https://esco.ec.europa.eu/en/use-esco/use-esco-services-api. Search, suggest and `/resource/skill` endpoints take a `language` parameter. Source: https://ec.europa.eu/esco/api/doc/esco_api_doc.html. **No rate limits are documented.** For a Worker, load the CSV into D1 rather than calling the API at runtime.
- **Licence:** reuse follows Commission Decision 2011/833/EU. ESCO "can be downloaded, used, reproduced and reused for any purpose … by any interested party free of charge". You must display "This service uses the ESCO classification of the European Commission." Modified versions must be marked as such. Source: https://esco.ec.europa.eu/en/about-esco/faq?page=1. The API software itself is EUPL 1.2. Source: https://esco.ec.europa.eu/en/use-esco/use-esco-services-api
- **Crosswalk:** an official ESCO↔O*NET crosswalk exists at occupation level only, published Oct 2022 as CSV. Source: https://esco.ec.europa.eu/en/about-esco/data-science-and-esco/crosswalk-between-esco-and-onet

### O*NET (US DOL) — secondary, for tech aliases
- **Licence:** O*NET 31.1 database under CC BY 4.0, with attribution to USDOL/ETA and changes indicated. Source: https://www.onetcenter.org/license_db.html
- **Languages:** English, plus Spanish resources. No Italian. Source: same URL.
- **Tech coverage:** the Technology/Software Skills file lists 180 "Hot Technologies" and 2,400+ "In Demand" software linkages. Formats: CSV, Excel, JSON, SQL, RDF, plus web services. Source: https://www.onetcenter.org/database.html
- **Use:** seed the custom tech-tool list (names and aliases). Do not use it as the canonical ID space for an Italian/EU market.

### Lightcast Open Skills — not recommended
- 34,000+ skills, and the site has a Skills Extractor. Source: https://lightcast.io/open-skills
- **Free access:** only "for nonprofit organizations and public-good initiatives, subject to approval". Capped at 50 extraction calls per month and "not intended for production-scale workloads". For-profit or production use requires a commercial licence. Source: https://docs.lightcast.io/lightcast-api/docs/api-access
- "API access is now available on a contract basis." Use terms depend on the licence type requested. Source: https://lightcast.io/open-skills/faqs
- Language support for Italian is **not documented** in the pages I read.

### Others (not investigated in depth)
EU tools built on ESCO (Europass) and national taxonomies were not assessed. ESCO already covers Italian, so they add little here.

## 2. Extraction approaches

| Approach | Pros | Cons |
|---|---|---|
| Dictionary/alias matching (ESCO EN+IT labels + custom tech list) | $0, deterministic, runs in a Worker, explainable | Misses paraphrases ("build REST services" vs. "API development"). Ambiguous short tokens ("R", "Go", "SAP"). Italian inflections. Labels are long noun phrases that rarely appear verbatim. |
| LLM extraction | Handles paraphrase, both languages, required vs. nice-to-have, years of experience. Can output a canonical English name. | Costs money. Can hallucinate or produce unstable names. Output still needs linking to IDs. |
| Embedding linking (mention → nearest ESCO label) | Multilingual: `bge-m3` maps IT and EN mentions to one space. Cheap. | Needs a similarity threshold. Near-misses happen. |
| **Hybrid (recommended)** | Dictionary pass for high-precision hits. LLM for recall. Embeddings plus a D1 cache for linking. Unknowns go to a review queue. | More moving parts |

**Accuracy evidence.** I read search abstracts and snippets only, not the full papers.
- A benchmark study found LLMs achieve "limited performance" on skill extraction compared with supervised methods. Source: https://arxiv.org/pdf/2402.03832
- A 2025 ESCO/EQF linking paper found entity linking works best for skills. Generative LLMs "do not offer immediate improvements". Best reported F1 is 54.3 on the Green et al. benchmark. Source: https://arxiv.org/abs/2512.03195
- A bi-encoder entity-linking approach to ESCO, trained on synthetic data. Source: https://arxiv.org/abs/2401.17979
- An LLM pipeline (Claude Sonnet 3.7, few-shot + reranking) scores about 0.56 end-to-end for Turkish. Source: https://arxiv.org/html/2601.22885v1

These benchmarks use strict span-level matching against the full ESCO list. A dashboard that needs the top ~20 skills per posting for aggregation is more forgiving, but measure it with your own eval set. Precise accuracy for this design is **unverified** until that eval exists.

**Suggested LLM output contract** (design idea, not code):
`[{mention, canonical_en, type: tool|skill|knowledge|language|soft, importance: required|preferred, years?}]`
Keep the prompt identical for every posting so the model's output vocabulary stays stable.

## 3. Rough cost estimates

Assumptions are mine and **unverified**; measure them on real postings.
- A posting is about 1,000 tokens after stripping boilerplate. Italian probably uses somewhat more.
- Instructions plus schema add about 500 tokens, so input is about 1,500 tokens per posting.
- Output is about 250 tokens of JSON.
- Add +30% for newer-tokenizer models. Anthropic says Claude 4.7+ models produce about 30% more tokens for the same text. Source: https://platform.claude.com/docs/en/about-claude/pricing
- No prompt caching assumed. The 500-token prefix is probably below cache minimums (not verified).

**Prices** (USD per MTok, input / output):
- Claude Haiku 5.5: $0.10 / $0.50, batch $0.05 / $0.25. Sonnet 5.6: $2 / $10, batch $1 / $5. Batch is 50% off. Source: https://platform.claude.com/docs/en/about-claude/pricing
- OpenAI gpt-6-luna: $0.10 / $0.50. gpt-5.4-nano: $0.20 / $1.25. gpt-4o-mini: $0.15 / $0.60. gpt-6.1-terra: $1 / $5. Batch and Flex are about 50% off. Embeddings: text-embedding-3-small is $0.02 per MTok. Source: https://developers.openai.com/api/docs/pricing

**Cost per 1,000 postings** (1.5M input + 0.25M output tokens):

| Model | Standard | Batch (~50%) |
|---|---|---|
| Claude Haiku 5.5 | $0.275 (≈$0.36 with +30% tokens) | ≈$0.14–0.18 |
| OpenAI gpt-6-luna | $0.275 | ≈$0.14 |
| OpenAI gpt-4o-mini | $0.375 | ≈$0.19 |
| OpenAI gpt-5.4-nano | $0.61 | ≈$0.31 (Flex) |
| OpenAI gpt-6.1-terra | $2.75 | ≈$1.38 |
| Claude Sonnet 5.6 | $5.50 (≈$7.15 with +30%) | ≈$2.75–3.60 |

**Monthly, 30 days, cheap model:**

| Postings/day after de-dup | Standard | Batch |
|---|---|---|
| 150 | ≈$1.2–1.6 | ≈$0.6–0.8 |
| 1,000 | ≈$8–11 | ≈$4–5.4 |
| 3,000 | ≈$25–32 | ≈$13–16 |

To fit a cap of about $5/month:
- de-duplicate across sources first;
- send only postings whose dictionary pass finds fewer than N skills, or only postings in your target role families;
- use batch;
- set a hard daily budget counter in D1.

**Embeddings and vectors (Cloudflare):**
- Workers AI `@cf/baai/bge-m3` (multilingual) costs $0.012 per MTok. There are 10,000 free Neurons/day, then $0.011 per 1k Neurons. Source: https://developers.cloudflare.com/workers-ai/platform/pricing/
- Embedding all ESCO EN+IT labels once costs well under $1, probably inside the free allocation. This is my estimate.
- Vectorize free tier: 5M stored and 30M queried dimensions per month. Paid tier: 10M stored and 50M queried included, then $0.05 per 100M stored and $0.01 per 1M queried. Source: https://developers.cloudflare.com/vectorize/platform/pricing/
- 13,939 skills × 1,024 dims ≈ 14.3M stored dims. That is over the free tier and slightly over paid-included, so the overage is cents. Option: index only relevant ESCO subsets (ICT, transversal, language) to fit the free tier. **Unverified:** bge-m3 output dimension of 1,024; check the model card.
- **Querying cost is driven by caching.** Without a cache, 3k postings/day × 15 mentions × 1,024 dims ≈ 1.4B dims/month, about $13.
- With a D1 cache of mention → ESCO ID, only new distinct strings get queried. At an assumed ~2k/day that is about 61M dims/month, about $0.11.

**CVs:** a few CVs at about 3k tokens each on Sonnet 5.6 cost cents in total.

## 4. How normalized skills power the features

- **Market insights:** count postings per ESCO skill ID per week, split by language, region and role. Rank by growth rate, for example 4-week vs. 12-week share. IDs merge "Python" and "programmazione Python" into one series. ESCO's hierarchy and reusability levels allow roll-ups such as "ICT skills" and filtering out transversal skills.
- **CV-to-job matching:** represent CV and job as sets of ESCO IDs with weights (required > preferred; down-weight transversal skills by reusability level). Score by weighted coverage of the job's required skills. Optionally add embedding similarity so near-equivalent skills earn partial credit.
- **Market-fit score:** across the relevant posting pool, the share of demand weight (frequency × recency) the CV covers.
- **Skill-gap recommendations / to-do list:** missing skills ranked by demand weight × how many top-ranked jobs they would unlock. Jobs ranked by coverage for the "apply in order of relevance" list.
- **Stable IDs also make trend history survive re-extraction.** Store `taxonomy_version` with each mapping. ESCO versions change, and the API's `selectedVersion` shows several are live.

## Sources
- https://esco.ec.europa.eu/en/about-esco/what-esco
- https://esco.ec.europa.eu/en/use-esco/download
- https://esco.ec.europa.eu/en/use-esco/use-esco-services-api
- https://esco.ec.europa.eu/en/use-esco/use-esco-services-api/esco-web-service-api
- https://ec.europa.eu/esco/api/doc/esco_api_doc.html
- https://esco.ec.europa.eu/en/about-esco/faq?page=1
- https://esco.ec.europa.eu/system/files/2021-07/Handbook.pdf
- https://esco.ec.europa.eu/en/about-esco/escopedia/escopedia/skills-pillar
- https://esco.ec.europa.eu/system/files/2025-12/MSWG%20November%202025%20Towards%20ESCOv2.0_Final.pdf (snippet only)
- https://esco.ec.europa.eu/en/about-esco/data-science-and-esco/crosswalk-between-esco-and-onet
- https://www.onetcenter.org/license_db.html
- https://www.onetcenter.org/database.html
- https://lightcast.io/open-skills
- https://lightcast.io/open-skills/faqs
- https://docs.lightcast.io/lightcast-api/docs/api-access
- https://platform.claude.com/docs/en/about-claude/pricing
- https://developers.openai.com/api/docs/pricing
- https://developers.cloudflare.com/workers-ai/platform/pricing/
- https://developers.cloudflare.com/vectorize/platform/pricing/
- https://arxiv.org/pdf/2402.03832, https://arxiv.org/abs/2512.03195, https://arxiv.org/abs/2401.17979, https://arxiv.org/html/2601.22885v1 (abstracts/snippets only)
