# 0007. AI SDK via AI Gateway, own provider keys, three-layer spend cap

- Status: Accepted, pending verification in later build tickets (extended by [0027](0027-ai-feature-catalogue-and-guardrails.md): model tiers and retry model, `store: false`, no Gateway caching on user tasks, inline-only files, an eval gateway; by [0028](0028-cv-import-pipeline.md): our code alone retries `cv.import`)
- Date: 2026-12-23

## Context

The app uses both OpenAI and Claude behind one abstraction, switchable at runtime as a demo feature, with a hard spend cap and per-user rate limits. The Vercel AI SDK gives one API with schema-validated structured output for both providers. Cloudflare AI Gateway adds spend policies, logging, caching and fallback. Gateway and provider caps record spend after a request, so they can overshoot. Source: [research 04](../planning/research/04-ai-and-documents-on-workers.md).

## Decision

- **AI SDK** (`ai` + `@ai-sdk/openai` + `@ai-sdk/anthropic`, pinned) behind one `getModel(task)` function. The active provider is an admin setting in D1.
- All calls routed through **AI Gateway** with **our own provider keys (BYOK)**. *Amended 2026-12-26:* by a small `fetch` given to the official providers, not by `ai-gateway-provider`, which is deprecated and can't send batches.
- **Three-layer spend cap:**
  1. AI Gateway monthly spend policy.
  2. Provider hard caps: OpenAI project hard limit; Claude limit on a non-default workspace.
  3. An **app ledger** in D1 (`ai_usage`) checked **before** each call; the only layer that blocks before spending.
- **Per-user throttling** with the Workers Rate Limiting binding.
- Schemas in Zod with nullable (not optional) fields; validate again in app code and retry once on failure.

## Alternatives considered

- **Direct provider SDKs with a hand-written adapter.** Rejected: more code to maintain for no user-visible gain.
- **Unified Billing (prepaid Cloudflare credits).** Rejected: a natural ceiling, but loses the provider dashboards and provider-side caps.

## Consequences

- Which model sits in which tier, prompts and caching rules belong to the AI-features design, not this ADR.
- The app maintains a price table for the ledger.
- Non-production AI behaviour is set in [0010](0010-environments.md).
- **To verify in [#4](https://github.com/AdrianPaval/jobdash/issues/4), still open:** the calls below with an Anthropic key.
- **To verify in [#34](https://github.com/AdrianPaval/jobdash/issues/34):** `unpdf` and `mammoth` run inside the OpenNext bundle for CV import (both already run on plain workerd, [0028](0028-cv-import-pipeline.md)).

## Verified (2026-12-26)

`ai` 7.1.20, `@ai-sdk/openai` 4.0.144 and `@ai-sdk/anthropic` 4.0.128, in the deployed preview ingest Worker, on fictional postings. Facts from the docs and source: [research for build 0.4](../planning/research/build-0.4-data-and-ai.md).

- **`streamText` and `Output.object` work on workerd through AI Gateway: yes for OpenAI** (`gpt-6-luna`, reasoning effort `none`, `store: false`). Batches too, see [0017](0017-skill-extraction-and-normalization.md). The whole run cost about $0.0002.
- **The gateway goes in `fetch`, not in `baseURL`.** The SDK reads Anthropic's batch results from an absolute address and drops the key when the host isn't the base URL's.
- **The gateway answers 401 without its token.** The Worker holds a token that can only run requests on that one gateway.
- **The gateway's monthly cap is a Policy** ("Allow until capped"), since its spend limits are deprecated. By its docs it lets traffic through when it fails, and it counts only calls whose answer holds token counts. So the provider caps and the ledger are what really stop spending on batches.
- **Two settings of a new gateway must be turned off:** "Unified Billing for third-party providers", so a call without our key fails instead of being billed by Cloudflare, and "Multi-provider routing", so a call can't go to another company.
- **OpenAI's project limit blocks only with "Enforce a hard limit" on.** Otherwise it only sends alerts.

## Built (2027-01-02, [#13](https://github.com/AdrianPaval/jobdash/issues/13), first part)

On made-up models only. By the owner's decision no real call is made until the whole app is built, so the Anthropic check above waits for that test.

- **The ledger is `core/ai/ledger.ts`.** One row per attempt, in micros (a millionth of a US dollar), written before the call. The `INSERT … SELECT … WHERE` that writes it also checks every limit, so parallel calls can't pass one together.
- **A reservation is the most a call can cost:** its input by length, and an output as long as it may be.
- **How an attempt ends:** an answer is settled at its real cost, also when it doesn't fit the schema. A call that the provider turned away (4xx except 408, 503, 529) is released. Any other failure may have been billed, so the whole reservation counts as spent.
- **We retry, not the AI SDK** (`maxRetries: 0`), or its hidden attempts would have no row. Only an answer that doesn't fit is asked for again, once.
- **AI has one switch, and it starts off.** Switching it on and changing a limit need a fresh sign-in; switching it off never does.
- **The global cap is $10 per calendar month** in UTC, until the owner changes it.
- **Prices are in code,** in `core/ai/models.ts`, and not in a table: a new model or price is a pull request anyway ([0027](0027-ai-feature-catalogue-and-guardrails.md)).
- **The rate limit per user** comes with the first AI feature for users ([#31](https://github.com/AdrianPaval/jobdash/issues/31)).
