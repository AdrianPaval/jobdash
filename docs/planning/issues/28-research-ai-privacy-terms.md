Type: research
Status: resolved
Assignee: claude (research session, 2026-12-23)
Blocked by:
Map: ../map.md

# Research: privacy terms for sending CVs to AI providers

## Question

Before the AI feature catalogue is decided ([Decide the AI feature catalogue and its guardrails](29-ai-feature-catalogue-and-guardrails.md)), what do current primary sources say about sending CV content (personal data of the owner, members and recruiter guests) to OpenAI and Anthropic through Cloudflare AI Gateway ([ADR 0007](../../adr/0007-ai-sdk-gateway-byok-spend-cap.md))?

Look at:
- **Retention and training, per provider (API, not consumer apps):**
  - default retention of inputs and outputs;
  - zero-data-retention or modified-retention options, who qualifies, and whether they cover file inputs (native PDF), structured output and batch;
  - whether API data trains models by default.
- **Where data is processed:** EU data residency or regional processing options for each provider, and their price or eligibility. Does BYOK through AI Gateway ([ADR 0007](../../adr/0007-ai-sdk-gateway-byok-spend-cap.md)) change where requests go?
- **Contracts:** each provider's data processing agreement / DPA and sub-processor list, the transfer mechanism (EU–US Data Privacy Framework, SCCs), and whether a solo developer's account gets them automatically.
- **Cloudflare AI Gateway:** what it logs and caches by default, whether `collectLog: false` ([ADR 0014](../../adr/0014-observability.md)) also excludes cache storage, and its own retention and region. Does Gateway caching (if used for CV prompts) store CV text?
- **Files API vs inline:** whether uploading a PDF via a provider Files API stores it beyond the request, and how to delete it. Compare with inline base64 (research 04 §7).
- **What the privacy page must say** under GDPR for this processing: purpose, legal basis for the owner, members and guests, the processors, transfers, retention, and the right to object. The map's standing preference is GDPR-minimal with AI processing disclosed. Note the Italian Garante's guidance on generative AI if it adds anything.
- **Practical consequences:** whether to strip contact details (name, email, phone) before AI calls, and what that costs in output quality for import parsing versus suggestions.

For each: current terms with links and dates, gaps, and anything unverifiable. Output: findings in `research/28-ai-privacy-terms.md`. It blocks [Decide the AI feature catalogue and its guardrails](29-ai-feature-catalogue-and-guardrails.md).

## Answer

Resolved 2026-12-23 (research session). Full findings, every claim linked and dated: [research/28-ai-privacy-terms.md](../research/28-ai-privacy-terms.md).

- **Training:** neither Anthropic nor OpenAI trains on API data by default.
- **Retention:** both keep inputs and outputs **up to 30 days** by default (Anthropic deletes within 30 days and keeps flagged content up to 2 years; OpenAI keeps abuse-monitoring logs up to 30 days). Zero data retention is **sales-only** on both and doesn't cover either Files API or Batch.
- **Trap:** the AI SDK's OpenAI provider uses the Responses API with `store` **defaulting to `true`**, which adds ≥ 30 days of stored responses. Every OpenAI call needs `providerOptions.openai.store: false`.
- **Covered Models:** Anthropic's Opus 5.6, Fable and Mythos require 30-day retention plus safety review. The map's tiers (Sonnet 5.6, Haiku 5.5) are not covered.
- **Residency:**
  - Anthropic has **no EU option**: inference is `global`/`us` only, storage `us` only.
  - OpenAI offers EU storage and processing for `gpt-6.2-sol`/`gpt-6-luna` only through **sales**, at +10%. Routing to `eu.api.openai.com` through the Gateway is unverified.
  - BYOK changes where the key is stored, not where requests go. The Gateway itself can't be pinned to the EU.
  - So both providers mean US transfers by default.
- **Contracts:**
  - Anthropic's DPA comes automatically with the Commercial Terms (Anthropic Ireland, Limited for EEA customers; SCCs).
  - OpenAI's DPA is incorporated into the Services Agreement (OpenAI Ireland Ltd; SCCs), and it also has an "Execute DPA" form; whether a self-serve account must execute it is unverified.
  - Cloudflare's DPA comes with the self-serve agreement and claims Data Privacy Framework (DPF) compliance.
  - DPF list status couldn't be verified for any of the three (the official list renders client-side).
- **AI Gateway:**
  - Logs (prompt + response) are on by default: **7 days** for gateways created on or after 2026-09-24, **until deleted** for older ones.
  - `collectLog: false` drops the whole entry, while `cf-aig-collect-log-payload: false` keeps only metadata. **Logpush exports bodies regardless.**
  - Caching is **off by default** and separate from logging, so `collectLog: false` does **not** stop a cached CV response from being stored (TTL 60 s–1 month).
- **Files API vs inline:** both Files APIs keep files until deleted and aren't ZDR-eligible. Inline base64 adds nothing beyond default retention, fits the ≤ 5 MB import cap, and is the AI SDK's default.
- **GDPR:**
  - The owner is the controller for members and guests, and the three providers are processors.
  - The privacy page (EN + IT) lists the purposes, the legal basis per group (6(1)(b) or consent are the realistic options), the processors and the switchable provider, the US transfers with their SCCs (plus DPF for Cloudflare), retention on both sides, the rights and the Garante complaint route.
  - Art. 21 objection applies only to (e)/(f).
  - No 2026 Garante generative-AI guidance was found; its Character.AI decision stresses transparency.
- **Contact details:** leaving them out costs nothing for suggestions, translation and review. For import, email, phone and URLs can be redacted by regex on the text path only; the name is harder, and the native-PDF path can't be redacted.

Options for the catalogue, the provider comparison table, the new Phase 0 checks and the unverified list are in the findings file.
