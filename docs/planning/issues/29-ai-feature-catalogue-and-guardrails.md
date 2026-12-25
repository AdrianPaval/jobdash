Type: grilling
Status: resolved
Assignee: claude (grilling session, 2026-12-24)
Blocked by: 28
Map: ../map.md

# Decide the AI feature catalogue and its guardrails

## Question

Which AI features ship in P4, and what rules do all of them follow: models, cost, caching, grounding, review and evaluation?

Fixed inputs:
- the AI stack, Gateway, BYOK and three-layer spend cap ([0007](../../adr/0007-ai-sdk-gateway-byok-spend-cap.md));
- per-role caps, the guest pool and the per-user provider override ([0021](../../adr/0021-roles-capabilities-and-invites.md));
- prompts living with their feature, with a version string ([0022](../../adr/0022-module-boundaries-and-folder-layout.md));
- the CV schema, the import target `CvImportDraft` → `draftToContent`, and the "Translate with AI" spot ([0026](../../adr/0026-cv-content-schema-cloning-and-active-cv.md));
- skills user-confirmed ([0017](../../adr/0017-skill-extraction-and-normalization.md));
- market-fit and skill demand from `market_stat` ([0020](../../adr/0020-relevancy-and-market-fit-scoring.md), [0025](../../adr/0025-market-insights-catalogue-and-aggregation.md));
- the privacy findings from [Research: privacy terms for sending CVs to AI providers](28-research-ai-privacy-terms.md).

**Facts from [Research: privacy terms for sending CVs to AI providers](28-research-ai-privacy-terms.md)** ([findings](../research/28-ai-privacy-terms.md), "Implications for the AI feature catalogue" lists the options). Decide on each:
- **OpenAI `store`:** the AI SDK's OpenAI provider uses the Responses API with `store` defaulting to `true`, which means ≥ 30 days of stored responses at OpenAI. Choose `store: false` on every call (enforced in the task wrapper, with a test), `openai.chat()`, or disclose.
- **Retention you can't switch off without sales:** both providers keep inputs and outputs up to 30 days (Anthropic up to 2 years if flagged). ZDR is sales-only and excludes Files and Batch. Anthropic's Covered Models (Opus 5.6, Fable, Mythos) force 30-day retention plus safety review: keep CV tasks on non-covered models, or accept it. No batch for CV features.
- **Residency:** Anthropic has no EU option; OpenAI EU is sales-only, +10%, with Gateway routing unverified. Decide whether to accept US transfers under SCCs for both, or pursue OpenAI EU and accept that the provider switch also becomes a residency switch.
- **Contact details per feature:** an allow-list of input fields per task. Suggestions, translation, review and cover letter need no contact fields (copy or fill them in code). For import, decide whether to regex-redact email, phone and URLs on the text path; the native-PDF path can't be redacted.
- **Gateway logging for CV calls:** `collectLog: false` (ADR 0014; no cost metadata in Gateway), or `cf-aig-collect-log-payload: false` (metadata kept, bodies dropped). Either way, no Logpush, which exports bodies regardless.
- **Caching:** Gateway caching is off by default and **not** governed by `collectLog`. With it on, CV responses (import drafts with contact details) are stored at Cloudflare for the TTL, at an undocumented location. Choose between no CV caching at the Gateway, an app-side D1 cache keyed by `(task, prompt version, model, content hash)` and deleted with the CV or account, or no cache.
- **Files API vs inline:** inline base64 on both providers has the smaller footprint and fits the ≤ 5 MB cap. The Files API keeps files until deleted and isn't ZDR-eligible.
- **GDPR:**
  - the legal basis per group: 6(1)(b) for user-initiated actions, a one-time withdrawable "Use AI features" consent (which doubles as an AI-off switch), or a mix;
  - what the EN/IT privacy page lists: purposes, processors and the switchable provider, US transfers with SCCs (DPF for Cloudflare), retention on both sides, rights, and the Garante;
  - a one-line disclosure at each AI entry point (for [Prototype the AI features UI](31-prototype-ai-features-ui.md)).
- **Guest imports:** guests hold fictional data, but an import may be a recruiter's real CV. Treat it like member data, add a notice, or disable import for guests.

The answer should cover:
- **The catalogue:**
  - candidates: CV import parsing, "suggest skills from my experience", improvement suggestions per section or entry, "Translate with AI" for a cross-language clone, and the original "AI review vs a typical strong candidate", reframed so it rests on market data (skill demand and gaps for the target role) rather than invented candidates;
  - also decide on job-specific tailoring (CV vs one job's skills) and a cover-letter draft: in or out of scope.
- **Per feature:**
  - input (which content, with or without contact details);
  - output Zod schema (flat and nullable, research 04 §2);
  - model tier (cheap or default);
  - estimated cost per call against the guest $0.20/day cap;
  - streaming or not;
  - the `ai_usage` `task` name.
- **Guardrails:**
  - "AI proposes, the user confirms", item by item;
  - never inventing employers, dates, metrics or skills: how this is enforced (grounding to entry ids, a post-check against the source text);
  - output always in the CV's language;
  - prompt-injection handling for imported documents.
- **Caching:** by `(task, prompt version, model, content hash)` in our own table, or Gateway caching, or none. Research 28: `collectLog: false` does not govern Gateway caching, and a cached CV response is stored at Cloudflare for the TTL.
- **Privacy:** the items listed under "Facts from Research 28" above, the privacy page outline, and the Phase 0 checks research 28 added to the map.
- **Provider switching UX:** the owner's default switch, the per-user override (`user_pref.ai_provider_override`), showing which model produced an output, and cap-reached and provider-down states (EN/IT copy).
- **Evaluation:** a labelled fixture set per feature, kept in the repo; what is measured; manual live runs only ([0024](../../adr/0024-testing-strategy.md)).
- **Phasing:** which features ship first in P4.

Output: an ADR (amending 0007 where needed), the glossary in step, and any new Phase 0 checks.

## Answer

Resolved 2026-12-24 by grilling with the owner, who accepted every recommendation (18 questions, asked one at a time). Full record: [ADR 0027](../../adr/0027-ai-feature-catalogue-and-guardrails.md). It amends [0014](../../adr/0014-observability.md) and extends 0007, 0018, 0021, 0022, 0023, 0024 and 0026. Claude facts (prices, `schema_enforcement_failed` on Sonnet 5.6, Covered Models, the cache minimum) were checked against the `claude-api` skill, not from memory.

- **Catalogue:** six features:
  1. CV import (`cv.import`);
  2. Suggest skills (`cv.suggest_skills`);
  3. Improve this entry (`cv.improve_entry`);
  4. Translate with AI (`cv.translate`);
  5. Market-grounded review on `market_stat` (`cv.market_review`);
  6. Tailor for a job (`cv.tailor_job`).
  
  **Cover letter is out of scope.**
- **Tiers:**
  - cheap: Haiku 5.5 / gpt-6-luna, for import and skills;
  - default: Sonnet 5.6 / gpt-6.2-sol, for the rest;
  - effort `low`;
  - one retry, on Sonnet 5.5 (schema-guaranteed) for Claude;
  - never a Covered Model;
  - the table lives in code;
  - every feature follows the switch.
- **Per feature:** the allow-listed inputs, flat nullable schemas built on a shared `Proposal`, and `maxOutputTokens` caps.
  - Typical cost per call: $0.001–0.072. A full guest demo is about $0.19 against $0.20/day.
  - Element streaming for Translate and Tailor only.
- **Guardrails:**
  - item-level proposals grounded by entry `id`;
  - the `checkGrounding` post-check withholds invented facts, wrong-language text and URLs in reasons, with a visible count;
  - AI never writes skills, and Tailor never proposes a missing one;
  - CV text in `cv.language`, explanations in the UI locale;
  - injection is handled structurally: no tools, tagged data blocks, output caps, a "not found in your file" flag on import.
- **Caching:**
  - Gateway caching never;
  - an app-side `ai_result` table keyed by `(user, task, prompt_version, model, input_hash)`, with Regenerate, proposal state, 30-day expiry and cascade deletes;
  - no explicit prompt caching.
- **Privacy:**
  - `buildInput` allow-lists with tests, and no contact fields;
  - regex placeholders everywhere;
  - import redacted on the text path, with text first and native PDF as the fallback;
  - OpenAI `store: false` with a test;
  - metadata-only Gateway logs (`cf-aig-collect-log-payload: false`, amending 0014; fallback `collectLog: false`), no Logpush;
  - inline only, no Files API or Batch;
  - US processing under SCCs for both providers, no EU residency;
  - Art. 6(1)(b) with a disclosure line at every entry point and a one-time notice (`ai_notice_seen_at`);
  - guest imports allowed as member data, with a notice and "Try a sample CV";
  - a 10-section `/privacy` outline.
- **Switching:**
  - the owner default is `app_setting.ai_default_provider`;
  - the override is set from Account or a provider chip on results;
  - model attribution on every result;
  - no automatic cross-provider fallback (the user chooses);
  - EN/IT copy for every cap and failure state.
- **Tailor** works on a copy of the active CV from the job panel, or on the current CV from the editor. The call is made after the copy exists.
- **Evaluation:**
  - CI unit tests for the deterministic guardrails;
  - manual `pnpm ai:eval` per feature over fictional EN/IT fixtures, both providers;
  - an owner rating with no LLM judge;
  - committed reports required on prompt changes;
  - a separate $5/month eval gateway.
- **Phasing:**
  - P4a: the foundation + Improve entry + Suggest skills;
  - P4b: Import;
  - P4c: Tailor, Market review, Translate.
- **Phase 0 checks added:**
  - Sonnet 5.6 / Haiku 5.5 at effort `low` through the pinned AI SDK on workerd via the Gateway;
  - `schema_enforcement_failed` catchable and retried on Sonnet 5.5;
  - `elementStream` element by element through the Gateway, both providers;
  - the eval gateway set up like production.
- **Handed on:** [Decide the CV import pipeline](30-cv-import-pipeline.md) and [Prototype the AI features UI](31-prototype-ai-features-ui.md) gain "Settled by" sections.
