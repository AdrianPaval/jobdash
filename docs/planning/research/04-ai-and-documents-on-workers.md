# Research 04: Multi-provider AI and document handling on Cloudflare Workers

Researched 2026-12-22 against primary sources (Anthropic docs, OpenAI developer docs, ai-sdk.dev, developers.cloudflare.com, library repos, npm registry). Every claim carries a link; items marked **UNVERIFIED** were not confirmed in a primary source.

## Summary

- **Abstraction:** Use the Vercel **AI SDK** (`ai` 7.1.18, `@ai-sdk/openai` 4.0.143, `@ai-sdk/anthropic` 4.0.127 on npm today). One `generateText`/`streamText` API with `output: Output.object({ schema })` gives schema-validated JSON and streamed partial objects for both providers. Cloudflare's docs and changelog show it running on Workers with `nodejs_compat`.
- **Runtime switch:** Keep a `provider` + `model` setting in D1/KV and resolve it per request to `openai(model)` or `anthropic(model)`. Optionally route both through **Cloudflare AI Gateway** with the `ai-gateway-provider` package (4.0.2), which also gives ordered fallback (for example Claude first, then GPT).
- **Spend cap, three layers:** (1) **AI Gateway spend policies**: hourly, daily, weekly or monthly UTC budgets; a request over the cap gets a 429; they apply to BYOK keys as well; (2) **provider-side hard caps**: an OpenAI project with "Enforce a hard limit" returns 429 `project_spend_limit_exceeded`, and a Claude Console workspace monthly limit returns 400; (3) an **app-side ledger** in D1 that adds up `usage` tokens × price and refuses before calling. Gateway and provider caps are eventually consistent and can overshoot slightly, so the app ledger is the precise one.
- **Models (Dec 2026):** Claude: `claude-sonnet-5-6` ($2/$10 per MTok) as the default, `claude-haiku-5-5` ($0.10/$0.50) for cheap parsing. OpenAI: `gpt-6.2-sol` ($2/$10) as the default, `gpt-6-luna` ($0.10/$0.50) for cheap work. The two tiers are priced the same, which makes the switch a fair A/B.
- **Structured-output caveat:** On Claude models **later than 5.5** (Opus/Sonnet 5.6), output is no longer grammar-guaranteed and can stop with `schema_enforcement_failed`. For guaranteed JSON, pin `claude-sonnet-5-5` / `claude-haiku-5-5`, or validate and retry once. OpenAI strict mode requires every field to be required (use nullable fields instead of optional ones).
- **CV import:** Send the PDF straight to the model as a `file` part. Both providers accept PDFs natively and both read text plus page images, which beats text extraction for multi-column CVs. Use `unpdf` (runs on Workers) for PDF text and `mammoth` (`{arrayBuffer}`) for DOCX, then send that text. A cheap model with a schema output does the parsing.
- **PDF CV generation:** Do it **client-side** with `@react-pdf/renderer` 4.9.2 in the browser and embedded TTF fonts. On Workers it hits a WASM block (yoga) and Node-only font loading. Server-side fallback: Cloudflare **Browser Run** (formerly Browser Rendering) PDF Quick Action rendering your own HTML CV template (paid plan: 10 browser-hours/month included). Italian accents (à è é ì ò ù) are in the WinAnsi/Latin set; embed a font anyway to be safe.

## Recommendations

1. `ai` + `@ai-sdk/openai` + `@ai-sdk/anthropic` behind one `getModel(task)` function. Each AI task (improve CV, parse import, market-fit, skill-gap) picks a tier (`smart` or `cheap`) from a table: `{ claude: { smart: 'claude-sonnet-5-5'|'claude-sonnet-5-6', cheap: 'claude-haiku-5-5' }, openai: { smart: 'gpt-6.2-sol', cheap: 'gpt-6-luna' } }`. The active provider is an admin setting in D1.
2. Route both providers through AI Gateway, using stored BYOK keys or Worker secrets. Turn on logging and analytics. Set a monthly spend **policy** (for example €10) plus a gateway rate limit (for example 30 requests/10 min, sliding). Use `cf-aig-metadata` with `user_id` for per-invitee budgets.
3. Also set provider hard caps: an OpenAI project spend limit with hard enforcement, and a Claude workspace monthly limit in a non-default workspace. These are the backstop if the gateway is bypassed.
4. Keep an app ledger table `ai_usage(user_id, provider, model, input_tokens, output_tokens, cost_usd, ts)` and check it before each call. This is the only cap that can block *before* the spend happens. The other two record spend after the request completes.
5. Use `streamText` for long prose (CV rewrite, market-fit review) and `generateText` + `Output.object` for parsing and scoring. Make all schemas nullable rather than optional (works with both OpenAI strict mode and Claude).
6. Prompts are bilingual: pass `locale: 'en'|'it'` and instruct the model to answer in the CV's language. Both providers list multilingual support ([Claude models overview](https://platform.claude.com/docs/en/about-claude/models/overview)). Store EN and IT CV variants separately.
7. PDF export: client-side `@react-pdf/renderer` with a registered TTF (for example Inter or Source Sans, static weights). Disable English hyphenation for IT text, or register an Italian `syllables` function.
8. Use AI Gateway caching only for deterministic, repeatable calls (for example a skill-gap analysis for the same job + CV hash, with a `cacheKey`). Cache matching is exact-match only.

---

## 1. Provider abstraction: AI SDK on Workers

- **Versions (npm registry, fetched 2026-12-22):** `ai` 7.1.18, `@ai-sdk/openai` 4.0.143, `@ai-sdk/anthropic` 4.0.127, `ai-gateway-provider` 4.0.2 (https://registry.npmjs.org/ai/latest and the matching URLs for the other packages).
- **Structured data:** The current SDK "standardizes structured object generation across model providers using the `output` property on `generateText` and `streamText`". `Output.object({ schema })` takes Zod, Valibot or JSON Schema, and a validation failure throws `AI_NoObjectGeneratedError`. `streamText` exposes `partialOutputStream`, and `elementStream` yields validated array elements. Other helpers: `Output.array`, `Output.choice`, `Output.json`. https://ai-sdk.dev/docs/ai-sdk-core/generating-structured-data
- **Anthropic provider:** `@ai-sdk/anthropic`. `structuredOutputMode`: `"auto"` (the default) uses native structured outputs when the model supports them and otherwise falls back to a JSON tool. The docs note that some Claude 5.x models default to native output and reject forced tool use. https://ai-sdk.dev/providers/ai-sdk-providers/anthropic
- **OpenAI provider:** Uses the Responses API by default ("Since AI SDK 5, the OpenAI responses API is called by default"). `strictJsonSchema` defaults to `true`. Optional schema properties aren't supported, so use `.nullable()`. PDFs can be passed as `file` parts. https://ai-sdk.dev/providers/ai-sdk-providers/openai
- **File parts (PDF):** `{ type: 'file', mediaType: 'application/pdf', data }`. `data` can be base64, a data URL, an ArrayBuffer/Uint8Array or a URL. Providers listed: Google, OpenAI, Anthropic. https://ai-sdk.dev/docs/foundations/prompts
- **Workers compatibility:** Cloudflare's Chat agent example calls `streamText` inside a Worker with `compatibility_flags = ["nodejs_compat"]` (https://developers.cloudflare.com/agents/examples/chat-agent/). Cloudflare's changelog announces AI SDK v6 support in `workers-ai-provider` v3 and `ai-gateway-provider` v3 (https://developers.cloudflare.com/changelog/post/2025-12-22-agents-sdk-ai-sdk-v6/). **UNVERIFIED:** I found no explicit Cloudflare statement for AI SDK **v7**. `ai-gateway-provider` 4.x presumably tracks v7; confirm with a spike.
- **Workers limits that matter here:** Paid plan CPU defaults to 30 s per request and can be raised to 5 min. Memory is 128 MB per isolate. There is no wall-clock limit while the client stays connected, so long streams are fine. The bundle limit is 64 MiB. The Free plan allows only 10 ms of CPU, which is too little for PDF parsing. Use the Paid plan. https://developers.cloudflare.com/workers/platform/limits/
- **Next.js on Workers:** Next.js presumably runs on Workers through the OpenNext adapter, but this research didn't verify that (another ticket covers it). Route handlers using the AI SDK return `result.toUIMessageStreamResponse()`-style streaming responses. **UNVERIFIED:** check the exact v7 helper name in the AI SDK docs during implementation.

## 2. Structured output per provider

| | Claude | OpenAI |
|---|---|---|
| Mechanism | `output_config.format` with `type: "json_schema"`, GA, no beta header. Strict tool use with `strict: true` | Responses API `text.format` = `{ type: "json_schema", name, schema, strict: true }` |
| Guarantee | "On Claude 5.5 and earlier models, structured outputs guarantee schema-compliant responses". On **later** models (5.6) output "might never match" and can end with `stop_reason: "schema_enforcement_failed"` (billed) | Strict mode constrains completed, non-refusal output. Handle the `refusal` field |
| Schema rules | Standard JSON Schema with limits. On 5.6, keywords that aren't JSON Schema (`nullable`, `x-order`) return a 400; use `type: ["string","null"]` | All properties required and `additionalProperties: false` (per the examples). Optional fields must become nullable |
| Incompatibilities | Not with citations (400) or prefill | Older models (gpt-4-turbo) fall back to JSON mode |
| Streaming | Supported. On 5.6, output streams in larger chunks with ping events up to 30 s apart; raise idle timeouts | Supported |

Sources: https://platform.claude.com/docs/en/build-with-claude/structured-outputs ; https://platform.claude.com/docs/en/build-with-claude/structured-outputs/later-models ; https://developers.openai.com/api/docs/guides/structured-outputs ; https://ai-sdk.dev/providers/ai-sdk-providers/openai

**Implication:** Write schemas once in Zod with nullable fields and no `.optional()`, and keep them flat. Always `safeParse` again in app code and retry once with the other provider or a 5.5 model if parsing fails.

## 3. Streaming

- The AI SDK `streamText` streams text, and `partialOutputStream` streams partial structured output (https://ai-sdk.dev/docs/ai-sdk-core/generating-structured-data).
- A Workers HTTP response can stream for as long as the client stays connected (https://developers.cloudflare.com/workers/platform/limits/).
- Claude 5.6 structured output streams in larger chunks; set idle timeouts above 30 s (https://platform.claude.com/docs/en/build-with-claude/structured-outputs/later-models).
- **UNVERIFIED:** AI Gateway caching of streamed responses. The caching page doesn't mention streaming (https://developers.cloudflare.com/ai-gateway/features/caching/). Assume streams aren't cached.

## 4. Models and pricing (USD per 1M tokens, standard tier)

### Claude (https://platform.claude.com/docs/en/about-claude/pricing , https://platform.claude.com/docs/en/about-claude/models/overview)

| Model | ID | Input | Output | Cache hit | Notes |
|---|---|---|---|---|---|
| Opus 5.6 | `claude-opus-5-6` | $4 | $20 | $0.20 | Anthropic's "start here" model; default effort `medium` |
| Sonnet 5.6 | `claude-sonnet-5-6` | $2 | $10 | $0.10 | "best combination of speed and intelligence" |
| Sonnet 5.5 | `claude-sonnet-5-5` | $2 | $10 | $0.10 | Last Sonnet with grammar-guaranteed JSON |
| Haiku 5.5 | `claude-haiku-5-5` | $0.10 | $0.50 | $0.01 | ≤100K-token prompts; $0.50/$2.50 above that |

All four have a 1M context window and 128K max output. Batch is 50% off. There is no free tier; the minimum credit purchase is $5. The current tokenizer produces roughly 30% more tokens than Claude 4.6 and earlier, so re-baseline any token estimates. Note: Opus 5.6 and Sonnet 5.6 are newer than the Claude API skill's cached table (2026-11-03). The live docs above are authoritative.

### OpenAI (https://developers.openai.com/api/docs/pricing , https://developers.openai.com/api/docs/models)

| Model | ID | Input | Cached | Output | Notes |
|---|---|---|---|---|---|
| GPT-6.3 Astra | `gpt-6.3-astra` | $8 | $0.40 | $40 | Flagship; "if you're not sure" start here; no Flex |
| GPT-6.2 Sol | `gpt-6.2-sol` | $2 | $0.10 | $10 | Balanced everyday model; no Flex |
| GPT-6.1 Terra | `gpt-6.1-terra` | $1 | $0.05 | $5 | Visual reasoning / computer use |
| GPT-6 Luna | `gpt-6-luna` | $0.10 | $0.01 | $0.50 | Cost-optimized, high volume |

Batch is 50% off, and Flex costs the same as Batch where offered.

**Cost sanity check (estimate):** a CV-improvement call of about 6K input and 3K output tokens on Sonnet or Sol costs about $0.042. A PDF CV import of 2 pages × about 2–3K tokens on Haiku or Luna costs under $0.01. Claude says PDF pages typically cost 1,500–3,000 text tokens each, plus image tokens (https://platform.claude.com/docs/en/build-with-claude/pdf-support). A personal dashboard should stay at a few dollars a month.

## 5. Spend caps and usage limits

| Layer | Mechanism | Behaviour at cap | Caveats |
|---|---|---|---|
| **AI Gateway Policies** (replace the older "spend limits") | Budgets per hour, day, week or month (UTC-aligned); scoped by user, email domain, IdP group or `cf-aig-metadata` keys; email/webhook alerts at up to 5 thresholds | 429 "Spending limit exceeded" | Spend is recorded after a request completes, so concurrent requests can overshoot. Changes take up to 15 min to apply. Cost is AI Gateway's estimate. https://developers.cloudflare.com/ai-gateway/features/policies/ |
| AI Gateway spend limits (legacy) | Up to 20 rules per gateway; rolling or fixed windows; apply to **both Unified Billing and BYOK** for models with known pricing | 429, or fallback to a cheaper model through a dynamic route | Marked as replaced by Policies; existing rules keep working. https://developers.cloudflare.com/ai-gateway/features/spend-limits/ |
| AI Gateway rate limiting | N requests per window, fixed or sliding, per gateway | 429 | Applies to the whole gateway, not per user. https://developers.cloudflare.com/ai-gateway/features/rate-limiting/ |
| OpenAI project spend limit | Monthly limit with "Enforce a hard limit"; key-level caps; Admin API `spend_limit` | 429 `project_spend_limit_exceeded` | Enforcement lags slightly. https://developers.openai.com/api/docs/guides/spend-limits |
| Claude workspace spend limit | Monthly limit per workspace (not the default workspace), set in the Console; email alerts | 400 `invalid_request_error` | The programmatic API is Enterprise-only or early access. https://platform.claude.com/docs/en/manage-claude/workspaces , https://platform.claude.com/docs/en/manage-claude/spend-limits-api |
| App ledger (own code) | Record `usage` from each AI SDK result × price table in D1; check before the call | Your own error message | The only layer that blocks before spending; needs a price table you maintain |

**Unified Billing option:** Load prepaid Cloudflare credits and call OpenAI and Anthropic without provider accounts. Cloudflare adds a 5% fee on credit purchases and passes token prices through with no markup. Credentials resolve in this order: a key on the request, then the gateway's `default` BYOK key, then Unified Billing. Turn on "Require provider credentials" to avoid billing your credits by accident. https://developers.cloudflare.com/ai-gateway/features/unified-billing/ . Prepaid credits are a natural hard ceiling, but you need your own keys to use the provider dashboards and caps.

## 6. Cloudflare AI Gateway (caching, logging, routing)

- **Features:** caching, spend/model-access policies, rate limiting, routing (aliases, dynamic routes, fallbacks), guardrails, DLP, BYOK, analytics (requests, tokens, cost), logging, custom metadata, custom costs. "Available on all plans." https://developers.cloudflare.com/ai-gateway/features/ , https://developers.cloudflare.com/ai-gateway/
- **Caching:** Exact match on a SHA-256 of provider, endpoint, model, auth header and body. TTL is set with `cf-aig-cache-ttl` (60 s to 1 month). Bypass with `cf-aig-skip-cache`, override the key with `cf-aig-cache-key`, and check `cf-aig-cache-status`. Text and image responses only; no semantic caching yet. https://developers.cloudflare.com/ai-gateway/features/caching/
- **AI SDK integration:** `ai-gateway-provider`: `createAiGateway({ binding: env.AI.gateway('gw') })` (Workers binding) or REST (`accountId`, `gateway`, `apiKey`). Wrap `createOpenAI` and `createAnthropic` instances and pass an array for ordered fallback. Per-request options: `cacheKey`, `cacheTtl`, `skipCache`, `metadata`, `collectLog`, `retries`. https://ai-sdk.dev/providers/community-providers/cloudflare-ai-gateway
- **Privacy note:** Gateway logs store prompts, which here means CV content. Set a short log retention, or `collectLog: false` for CV payloads, since the dashboard is invite-only and personal.

## 7. Parsing uploaded CVs on Workers

**Option A: native model PDF input (recommended for PDFs).**
- Claude: a `document` block with base64 or `file_id`; up to 600 pages per request (100 below 1M context) and a 128 MB request limit on the first-party API. Pages typically cost 1,500–3,000 text tokens each, plus image tokens. https://platform.claude.com/docs/en/build-with-claude/pdf-support
- OpenAI: `input_file` with `file_data` (base64), `file_id` or `file_url`; under 50 MB per request. The API extracts text and page images, which requires an image-capable model. https://developers.openai.com/api/docs/guides/pdf-files
- AI SDK: the same `file` part works for both providers (https://ai-sdk.dev/docs/foundations/prompts). Combine it with `Output.object(cvSchema)` on Haiku 5.5 or Luna.

**Option B: local extraction, then text to the model (cheaper; needed for DOCX).**
- PDF: `unpdf` 3.1.0. It supports serverless runtimes, has a Cloudflare Workers example, and provides `extractText` and `getDocumentProxy`. Caveats: no page rendering (no canvas); `{url}` loading fails, so pass bytes; cap pages yourself. https://github.com/unjs/unpdf
- DOCX: `mammoth` 1.13.1. `extractRawText({ arrayBuffer })` / `convertToHtml({ arrayBuffer })`, as documented for browser input. https://github.com/mwilliamson/mammoth.js . **UNVERIFIED** on workerd specifically. It is pure JS (JSZip), so it should work; if not, run mammoth in the browser before upload.
- Scanned or image-only PDFs have no text layer. Fall back to option A, where the model reads page images.

**Suggested flow:** upload, store the original in R2, then branch by type. For DOCX, run mammoth and send the text to the model with a schema. For PDF, run unpdf; if the text is too short (fewer than about 200 characters), send the PDF itself as a file part. Detect the language with the model, as a field in the schema output (`language: "en"|"it"`).

## 8. Generating PDF CVs

| Option | Where | Verdict |
|---|---|---|
| `@react-pdf/renderer` 4.9.2 | **Browser** | **Recommended.** JSX templates; `Font.register` with TTF/WOFF (static weights); standard fonts are Helvetica, Times and Courier; hyphenation defaults to `en-us`, so register Italian syllables or disable it. https://react-pdf.org/fonts |
| `@react-pdf/renderer` | Worker | Avoid. Workers refuse runtime WASM compilation, which yoga-layout needs. Community workarounds (precompiled WASM, asm.js yoga) plus Node-only font loading make it fragile. Sources: community issue, not official: https://github.com/diegomura/react-pdf/issues/2757 |
| `pdf-lib` 1.17.1 | Anywhere ("any modern JavaScript runtime") | Low-level, so you draw text yourself. Standard fonts are WinAnsi (218 Latin characters), which cover Italian accents. Embed a custom font with `@pdf-lib/fontkit` for anything wider. https://github.com/Hopding/pdf-lib |
| Cloudflare Browser Run PDF Quick Action / Puppeteer | Server (Cloudflare) | Good fallback for pixel-perfect HTML/CSS CVs and for emailing PDFs from the server. Free plan: 10 browser-minutes/day. Paid: 10 h/month, then $0.09/h. https://developers.cloudflare.com/browser-rendering/ , https://developers.cloudflare.com/browser-run/pricing/ , https://developers.cloudflare.com/browser-run/quick-actions/pdf-endpoint/ |
| Browser `window.print()` with print CSS | Browser | Zero dependencies, but output varies by browser. Fine as an MVP. |

**EN/IT text:** Every Italian accented letter (à, è, é, ì, ò, ù) is in WinAnsi/Latin-1, so even standard fonts render it. Still, embed one TTF family for consistent look and to support names with other diacritics (for example ł, ő). Keep separate EN and IT CV documents rather than translating at render time.

## Open questions / unverified

- AI SDK v7 on Workers: no explicit Cloudflare doc found (v6 confirmed). Spike `streamText` + `Output.object` on `wrangler dev` before you commit.
- Whether AI Gateway caches streaming responses: undocumented.
- Plan availability of AI Gateway Policies: not stated on the page.
- mammoth under workerd: not documented. Expected to work as pure JS.
- OpenAI strict-schema keyword limits: the "Supported schemas" section wasn't read in full (the page was truncated on fetch).

## Sources

- https://platform.claude.com/docs/en/about-claude/pricing
- https://platform.claude.com/docs/en/about-claude/models/overview
- https://platform.claude.com/docs/en/build-with-claude/structured-outputs
- https://platform.claude.com/docs/en/build-with-claude/structured-outputs/later-models
- https://platform.claude.com/docs/en/build-with-claude/pdf-support
- https://platform.claude.com/docs/en/manage-claude/workspaces
- https://platform.claude.com/docs/en/manage-claude/spend-limits-api
- https://developers.openai.com/api/docs/pricing
- https://developers.openai.com/api/docs/models
- https://developers.openai.com/api/docs/guides/structured-outputs
- https://developers.openai.com/api/docs/guides/pdf-files
- https://developers.openai.com/api/docs/guides/spend-limits
- https://ai-sdk.dev/docs/ai-sdk-core/generating-structured-data
- https://ai-sdk.dev/docs/foundations/prompts
- https://ai-sdk.dev/providers/ai-sdk-providers/anthropic
- https://ai-sdk.dev/providers/ai-sdk-providers/openai
- https://ai-sdk.dev/providers/community-providers/cloudflare-ai-gateway
- https://developers.cloudflare.com/ai-gateway/
- https://developers.cloudflare.com/ai-gateway/features/
- https://developers.cloudflare.com/ai-gateway/features/policies/
- https://developers.cloudflare.com/ai-gateway/features/spend-limits/
- https://developers.cloudflare.com/ai-gateway/features/rate-limiting/
- https://developers.cloudflare.com/ai-gateway/features/caching/
- https://developers.cloudflare.com/ai-gateway/features/unified-billing/
- https://developers.cloudflare.com/agents/examples/chat-agent/
- https://developers.cloudflare.com/changelog/post/2025-12-22-agents-sdk-ai-sdk-v6/
- https://developers.cloudflare.com/workers/platform/limits/
- https://developers.cloudflare.com/browser-rendering/
- https://developers.cloudflare.com/browser-run/pricing/
- https://github.com/unjs/unpdf
- https://github.com/mwilliamson/mammoth.js
- https://github.com/Hopding/pdf-lib
- https://react-pdf.org/fonts
- https://github.com/diegomura/react-pdf/issues/2757 (community, not official)
- npm registry: https://registry.npmjs.org/{ai,@ai-sdk/openai,@ai-sdk/anthropic,ai-gateway-provider,unpdf,mammoth,pdf-lib,@react-pdf/renderer}/latest
