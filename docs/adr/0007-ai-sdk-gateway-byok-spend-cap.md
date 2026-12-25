# 0007. AI SDK via AI Gateway, own provider keys, three-layer spend cap

- Status: Accepted, pending verification in Phase 0 (extended by [0027](0027-ai-feature-catalogue-and-guardrails.md): model tiers and retry model, `store: false`, no Gateway caching on user tasks, inline-only files, an eval gateway; by [0028](0028-cv-import-pipeline.md): our code alone retries `cv.import`)
- Date: 2026-12-23

## Context

The app uses both OpenAI and Claude behind one abstraction, switchable at runtime as a demo feature, with a hard spend cap and per-user rate limits. The Vercel AI SDK gives one API with schema-validated structured output for both providers. Cloudflare AI Gateway adds spend policies, logging, caching and fallback. Gateway and provider caps record spend after a request, so they can overshoot. Source: [research 04](../planning/research/04-ai-and-documents-on-workers.md).

## Decision

- **AI SDK** (`ai` + `@ai-sdk/openai` + `@ai-sdk/anthropic`, pinned) behind one `getModel(task)` function. The active provider is an admin setting in D1.
- All calls routed through **AI Gateway** (`ai-gateway-provider`) with **our own provider keys (BYOK)**.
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
- **To verify in Phase 0:** AI SDK v7 + `ai-gateway-provider` run on workerd (`streamText` and `Output.object`); `unpdf` and `mammoth` run inside the OpenNext bundle for CV import (both already run on plain workerd, [0028](0028-cv-import-pipeline.md)).
