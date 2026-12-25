# Research 28: privacy terms for sending CVs to AI providers

Researched 2026-12-23 against primary sources: Anthropic's platform docs, privacy center, Commercial Terms, DPA and trust portal; OpenAI's developer docs, DPA and sub-processor list; Cloudflare's developer docs and customer DPA; the EDPB; the Italian Garante; the AI SDK provider docs. Every claim carries a link, and every link was read on **2026-12-23** unless marked otherwise.

Markers:
- **UNVERIFIED**: no primary source was found or the page could not be read.
- **SALES**: needs an application, a contract, sales approval or a higher tier, so a solo pay-as-you-go account does not get it by default.
- **DEFAULT**: what a solo developer's self-serve account gets without asking.

Ticket: [Research: privacy terms for sending CVs to AI providers](../issues/28-research-ai-privacy-terms.md). Feeds [Decide the AI feature catalogue and its guardrails](../issues/29-ai-feature-catalogue-and-guardrails.md) and [Decide the CV import pipeline](../issues/30-cv-import-pipeline.md).

## Summary

- **Neither provider trains on API data by default** (Anthropic: "By default, we will not use your inputs or outputs from our commercial products" to train; OpenAI: API data "is not used to train or improve OpenAI models (unless you explicitly opt in)"). Pressing a provider feedback button is the main way to opt in by accident, and this app has no such button.
- **Both keep inputs and outputs for up to 30 days by default, and ZDR is SALES on both.** Anthropic deletes API inputs and outputs "within 30 days". OpenAI keeps abuse-monitoring logs "for up to 30 days". Zero data retention needs a sales contact (Anthropic) or prior approval (OpenAI). Flagged content can be kept up to 2 years at Anthropic.
- **Trap 1, the AI SDK's OpenAI provider stores every response by default.** It uses the Responses API, whose `store` option "Defaults to `true`". That adds **at least 30 days of stored responses** (application state) on top of the abuse logs. Setting `providerOptions.openai.store: false` on every call removes it. Anthropic has no equivalent store.
- **EU processing:**
  - Anthropic offers **no EU option at all**: inference geo is only `global` or `us`, and workspace (storage) geo is only `us`.
  - OpenAI offers EU (EEA + Switzerland) storage and inference for `gpt-6.2-sol` and `gpt-6-luna`, but only for "eligible organizations" via **sales** (SALES), at **+10%**, on `eu.api.openai.com`. AI Gateway's documented OpenAI route forwards to `api.openai.com`; routing to the EU host through Gateway is UNVERIFIED.
  - **Transfers to the US are therefore the default for both providers.**
- **Contracts:**
  - **Anthropic:** the DPA is incorporated into the Commercial Terms automatically (DEFAULT). EEA customers contract with **Anthropic Ireland, Limited**. Transfers rely on **SCCs** (no mention of the DPF).
  - **OpenAI:** the DPA is incorporated into the Services Agreement with **OpenAI Ireland Ltd** for EEA customers, transfers rely on SCCs, and the page also offers an "Execute Data Processing Agreement" form; whether executing it is required for a self-serve account is UNVERIFIED.
  - **Cloudflare:** the DPA is part of the Self-Serve Subscription Agreement, and it states Cloudflare "complies with the Data Privacy Framework", with SCCs as the fallback.
  - The official DPF list renders client-side and could not be read, so DPF status for all three is UNVERIFIED against the list itself.
- **AI Gateway:**
  - **Logs** are on by default, and they store prompts and responses. Gateways created on or after 2026-09-24 keep them **7 days** (Workers Logs); older gateways keep them **until deleted**.
  - **What `collectLog: false` does:** it drops the whole log entry. `cf-aig-collect-log-payload: false` keeps the metadata (tokens, cost) without the bodies. **Logpush exports encrypted bodies regardless of either header.**
  - **Caching** is **off by default** and is controlled separately from logging, so `collectLog: false` does not stop a response from being cached. A cached CV response is stored by Cloudflare for the TTL (60 s to 1 month). Where the cache physically sits is undocumented.
  - **Data localization:** AI Gateway supports neither Regional Services nor log jurisdiction restrictions.
- **Files API vs inline:**
  - Both providers' Files APIs keep uploads **until deleted** (or an optional expiry), and neither Files API is ZDR-eligible.
  - Inline base64 PDFs (Anthropic `document` block; OpenAI `input_file` with `file_data`) add no storage beyond the provider's default retention. The AI SDK sends a `file` part inline by default on both providers.
  - **Inline is the option with the smaller footprint, and nothing in the planned features needs a reusable file.**
- **GDPR (privacy page):**
  - **Roles:** the owner is the controller for members' and guests' data, and Anthropic, OpenAI and Cloudflare are processors under their DPAs.
  - **Art. 13 contents:** purposes, legal basis, recipients (processors), US transfers and their safeguards, retention periods, rights, and the right to complain to the Garante.
  - **Right to object:** Art. 21 applies only to legal bases 6(1)(e) and 6(1)(f), so the legal basis chosen decides whether it applies.
  - **The Garante** has no dedicated generative-AI guidance found for 2026. Its July 2026 Character.AI decision turned on transparency.
- **Stripping contact details:**
  - **Suggestions, translation and review:** these need nothing from `basics` except `headline`, so leaving the contact fields out costs no quality.
  - **Import parsing:** the model has to see the document. Contact fields can be pre-extracted locally and redacted only on the text path (DOCX, or a PDF with a text layer). The native-PDF path can't be redacted without re-rendering the PDF.

## Whose data is sent

From the ADRs and the AI-feature candidates in [issue 29](../issues/29-ai-feature-catalogue-and-guardrails.md) and the CV builder's AI hooks ([issue 27](../issues/27-prototype-cv-builder.md)):

| Data subject | What reaches an AI call | Notes |
|---|---|---|
| **Owner** | Their own real CV | Controller processing their own data; no notice to self is needed, but the owner is also the one choosing the processors. |
| **Members** ([0021](../../adr/0021-roles-capabilities-and-invites.md)) | Real CVs: name, email, phone, city, links, career history | The main GDPR case: real people, real data, owner as controller. |
| **Guests** ([0023](../../adr/0023-recruiter-sandbox-and-guest-lifetime.md)) | The seeded **fictional** persona by default | Real data only if a guest edits the persona with their own details or **imports their own CV** (guest cap: 3 imports, [0026](../../adr/0026-cv-content-schema-cloning-and-active-cv.md)). Treat it as possibly real. Accounts are deleted 30 days after the last activity. |
| Third parties | Organisation names; rarely a person's name inside free-text descriptions | The schema has no referees section, so this is incidental. |

Features that send CV text, by scope:

| Candidate feature | CV content sent | Needs `basics` contact fields? |
|---|---|---|
| CV import parsing → `CvImportDraft` | The whole uploaded document (PDF or extracted text) | The output must contain them, so the model sees them unless redacted beforehand (§7). |
| Suggest skills from my experience | Experience/project entries | No |
| Improve this entry with AI | One entry (+ headline/target role for context) | No |
| Translate with AI (cross-language clone) | Every translatable text field | No: name, email, phone and URLs are not translated and can be copied across in code. |
| Market-grounded review | Skills + years, headline, maybe summary; `market_stat` aggregates | No |
| Job tailoring / cover letter (in or out, per issue 29) | CV + one job posting | Cover letter: a greeting and signature need the name, which can be inserted in code afterwards. |

---

## 1. Retention and training (API, not consumer apps)

### Anthropic (Claude API, `api.anthropic.com`)

- **Training:** "By default, we will not use your inputs or outputs from our commercial products" (the Anthropic API included) to train models. The exceptions are explicit feedback (e.g. a thumbs up/down, kept with the conversation for up to 5 years) or "otherwise choose to allow us to use your data". The Commercial Terms say: "Anthropic may not train models on Customer Content from Services." Sources: [privacy center: Is my data used for model training?](https://privacy.claude.com/en/articles/7996868-is-my-data-used-for-model-training) (updated 2026-08-18); [Commercial Terms §B](https://www.anthropic.com/legal/commercial-terms) (page effective date shown: 2025-06-17).
- **Default retention:** "we automatically delete inputs and outputs on our backend within 30 days of receipt or generation". Content flagged by trust and safety: inputs and outputs "up to 2 years", classifier scores "up to 7 years". Other exceptions: services with longer retention under your control (Files API), legal compliance, and Covered Models. Source: [privacy center: How long do you store my organization's data?](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data) (updated 2026-07-01).
  - **Inconsistency to note:** the API docs say "Conversation content (your prompts and Claude's outputs) is not retained by default", yet the same page says "A Claude API organization with standard data retention already meets the 30-day requirement". Plan on the privacy center's **up to 30 days**. Source: [API and data retention](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention).
- **Covered Models need 30-day retention and safety review:** Claude Fable 5/5.1/5.2, Mythos 5/5.1/5.2 and **Opus 5.6**. The map's tiers (Sonnet 5.6, Haiku 5.5, per research 04) are **not** Covered Models. Picking Opus 5.6 or Fable for CV work would make 30-day retention mandatory even under ZDR. Source: [API and data retention, Model-specific data retention requirements](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#model-specific-data-retention-requirements).
- **ZDR (Legacy ZDR):** "Anthropic does not store customer prompts or responses at rest after the API response is returned, except where needed to comply with law or combat misuse." On the Claude API, "Contact the Anthropic sales team"; it is enabled per organization by the account team. **SALES.** Same source, §Legacy zero data retention.
  - Feature coverage from the [feature eligibility table](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#feature-eligibility):

    | Feature | ZDR-eligible? |
    |---|---|
    | Messages API | Yes |
    | PDF support (inline) | Yes |
    | Structured outputs | Yes, qualified: "Only the JSON schema is cached, for up to 24 hours since last use" |
    | Prompt caching | Yes: KV cache held in memory for the TTL |
    | Data residency (`inference_geo`) | Yes |
    | **Files API** | **No**: "Files retained until explicitly deleted or they reach their configured expiration" |
    | **Batch processing** | **No**: "29-day retention" |
    | Message threads | No |
    | Code execution | No |

  - Organizations with ZDR "cannot call the Claude API directly from a browser" (CORS rejected). That doesn't affect this app, which calls from the Worker.
  - **EFS ZDR** (Enterprise Frontier Safeguards) is in beta and also needs approval. SALES.
- **Schema caching:** JSON schemas are compiled and cached separately from content ("Do not include PHI in JSON schema definitions"). Ours are generic, so no CV content belongs in a schema description. Source: same page, §PHI handling guidelines.

### OpenAI (API Platform)

- **Training:** "As of March 1, 2023, data sent to the OpenAI API is not used to train or improve OpenAI models (unless you explicitly opt in to share data with us)." Every endpoint in the table shows "Data used for training: No". Source: [Data controls in the OpenAI platform](https://developers.openai.com/api/docs/guides/your-data).
- **Abuse-monitoring logs:** "Abuse monitoring logs may contain certain customer content, such as prompts and responses … By default, abuse monitoring logs are generated for all API feature usage and retained for up to 30 days, unless longer retention is required by law". Same source.
- **Application state (separate from the abuse logs):**
  - **`/v1/responses`: "a 30 day Application State retention period by default, or when the `store` parameter is set to `true`. In those cases, response data will be stored for at least 30 days."**
  - `/v1/chat/completions`: no application state unless `store` is on; the project's "API call logging" setting decides the default, and new organizations get "Enabled per call", which means `false`.
  - `/v1/files` and `/v1/batches`: "Until deleted".
  - Prompt caching: encrypted KV tensors in GPU-local storage, "not retained after the 24-hour expiration".
  - Source: same page, table and §`/v1/responses`.
- **The AI SDK default (important for ADR 0007):** "The default OpenAI model factory (`openai('model-id')`) uses the Responses API", and its provider option **`store` "Defaults to `true`"**. Unless every call passes `providerOptions: { openai: { store: false } }`, each CV prompt and response is stored by OpenAI for at least 30 days on top of the abuse logs. Source: [AI SDK OpenAI provider](https://ai-sdk.dev/providers/ai-sdk-providers/openai).
- **ZDR / Modified Abuse Monitoring:** "Currently, these controls are subject to prior approval by OpenAI and acceptance of additional requirements … Get in touch with our sales team". **SALES.** ZDR forces `store` to `false`. Not covered: `/v1/files`, `/v1/batches` and the other stateful endpoints marked "No". Exception: "Image and file inputs are scanned for CSAM content upon submission. If the classifier detects potential CSAM content, the image will be retained for manual review, even if Zero Data Retention … is enabled." Source: [Data controls](https://developers.openai.com/api/docs/guides/your-data).
- **Structured outputs:** the schema counts as "system data", which data residency doesn't cover. Source: [Data residency](https://developers.openai.com/api/docs/guides/data-residency).

### Batch (both)

Batch APIs store jobs: Anthropic for 29 days, OpenAI until deleted. Neither is ZDR-eligible. ADR 0017's Haiku batch handles **job postings** (no personal data), which is fine; CV features should not use batch.

## 2. Where data is processed

### Anthropic

- **Two settings:** "**Inference geo:** Controls where model inference runs … **Workspace geo:** Controls where data is stored at rest and where endpoint processing … occurs."
- **The values on offer:**
  - Inference geo is `"global"` (the default: "may run in any available geography") or `"us"`.
  - Current limitations: "**Inference geo:** Only `"us"` and `"global"` are available. **Workspace geo:** Only `"us"` is currently available."
  - **There is no EU option.**
- **Price:** for Claude 4.6 and later, `"us"` costs 1.1× and `"global"` costs the standard rate.
- **SDK support:** the AI SDK exposes it as `providerOptions.anthropic.inferenceGeo` ([AI SDK Anthropic provider](https://ai-sdk.dev/providers/ai-sdk-providers/anthropic)).
- Source: [Data residency](https://platform.claude.com/docs/en/manage-claude/data-residency).
- **Consequence:** every Claude call is a transfer outside the EEA (US or "any available geography"). The safeguard is the DPA's SCCs (§3).

### OpenAI

- **How it works:** "Data residency is a project configuration option … Eligible organizations can enable data residency when creating a project … Data residency endpoints are charged a 10% uplift for models released on or after March 5, 2026 … **Contact sales** to discuss your data residency needs and become eligible." **SALES**, +10%.
- **Europe (EEA + Switzerland):** `eu.api.openai.com`, regional storage **and** regional processing.
  - `/v1/responses` and `/v1/chat/completions` support regional processing for `gpt-6.2-sol` and `gpt-6-luna` (the map's two tiers).
  - `/v1/files` has regional storage but **no** regional processing.
- **What it doesn't cover:** "Data residency does not apply to system data", which includes the structured-output schema.
- **TLS:** for regional hosts, OpenAI uses Cloudflare Regional Services, "so that TLS termination and HTTPS decryption occur within the selected processing region".
- **Chat Completions limitation:** "Cannot set store=true in non-US regions."
- Source: [Data residency](https://developers.openai.com/api/docs/guides/data-residency).
- **Consequence:** without the sales step, OpenAI calls are processed globally, which means US transfers under SCCs (§3).

### Does BYOK through AI Gateway change where requests go?

- **The path:** Worker → AI Gateway (`gateway.ai.cloudflare.com/v1/{account}/{gateway}/openai|anthropic`) → the provider's default host.
  - Cloudflare's OpenAI route says to "replace `https://api.openai.com/v1`" with the Gateway URL. Anthropic's route proxies `/v1/messages`.
  - Sources: [AI Gateway: OpenAI](https://developers.cloudflare.com/ai-gateway/usage/providers/openai/), [AI Gateway: Anthropic](https://developers.cloudflare.com/ai-gateway/usage/providers/anthropic/).
- **BYOK changes only where the key lives**, not the route. Keys "are stored securely with Secrets Store", and "AI Gateway substitutes the stored provider key only when the provider authorization header is absent." Source: [BYOK](https://developers.cloudflare.com/ai-gateway/configuration/bring-your-own-keys/).
- **Gateway's own location:** AI Gateway shows ✘ for Regional Services and Geo Key Manager. Its Customer Metadata Boundary entry has the footnote "Jurisdictional Restrictions (storage) options for Logs are not supported today". So Gateway processing and log storage can't be pinned to the EU. Source: [Data Localization Suite compatibility](https://developers.cloudflare.com/data-localization/compatibility/).
- **UNVERIFIED:** whether the Gateway can forward to `eu.api.openai.com`. No Cloudflare page documents a regional OpenAI host. This matters only if EU residency is pursued.

## 3. Contracts: DPA, sub-processors, transfer mechanism

| | Anthropic | OpenAI | Cloudflare |
|---|---|---|---|
| **DPA** | [Data Processing Addendum](https://www.anthropic.com/legal/data-processing-addendum), effective 2025-02-24. "Customer is the controller and Anthropic is Customer's processor." | [Data Processing Addendum](https://openai.com/policies/data-processing-addendum/), effective 2026-01-01, "supplements, and is incorporated into, the OpenAI Services Agreement". | [Customer DPA](https://www.cloudflare.com/cloudflare-customer-dpa/), version 6.4, effective 2026-04-03. "Cloudflare is a Processor (or sub-Processor, as applicable)." |
| **Applies to a self-serve account?** | **DEFAULT.** The [Commercial Terms §C](https://www.anthropic.com/legal/commercial-terms): data "will be processed in accordance with the Anthropic Data Processing Addendum", "incorporated into these Terms by reference". | Incorporated by reference, plus an **"Execute Data Processing Agreement"** link. Whether self-serve customers must execute it is **UNVERIFIED**; executing it is free. | Forms part of the "Main Agreement", defined to include the "Self-Serve Subscription Agreement". |
| **EEA contracting entity** | "Anthropic Ireland, Limited if Customer resides in the European Economic Area" ([Commercial Terms](https://www.anthropic.com/legal/commercial-terms)) | "OpenAI Ireland Ltd" (the DPA) | Not checked |
| **Transfer mechanism** | EU SCCs (Module 2/3), UK and Swiss addenda. The DPA does not mention the DPF. | SCCs of 4 June 2021 (Module 2 when the customer is controller), UK Addendum. The DPA does not mention the DPF. | "Cloudflare complies with the Data Privacy Framework"; otherwise the EU SCCs apply. |
| **DPF list** | **UNVERIFIED.** [dataprivacyframework.gov/list](https://www.dataprivacyframework.gov/list) renders client-side; the served page held only its title. | **UNVERIFIED** (same) | Claimed in the DPA; not checked on the list |
| **Sub-processors** | [trust.anthropic.com/subprocessors](https://trust.anthropic.com/subprocessors): GCP, AWS, Azure (infrastructure, worldwide), Cloudflare (CDN), Stripe, WorkOS, Intercom, Sentry, Sift, Arkose, hCaptcha, support vendors, web-search vendors. No last-updated date shown; "Subscribe to updates" button. | [Sub-processor list](https://openai.com/policies/sub-processor-list/) (updated 2026-12-15): Cloudflare (TLS termination), Microsoft, CoreWeave, Oracle, GCP, AWS, Cerebras (infrastructure); TaskUs, Accenture (support/moderation); Snowflake, Fivetran, Cinder (*excluded under ZDR*). Subscription form. | [cloudflare.com/gdpr/subprocessors](https://www.cloudflare.com/gdpr/subprocessors/) (not read) |
| **Change notice / objection** | "reasonable notice"; object within 15 days | Blog, in-product notice or email; object within 30 days | Listed ≥30 days ahead; object within 10 days |
| **Breach notice** | "within 48 hours" | "without undue delay" | "without undue delay" |
| **Deletion at termination** | Within 30 days | Not quoted | Not quoted |

- **Business-use clause:** Anthropic's Commercial Terms say "Services under these Terms are not for consumer use". This portfolio app is the developer's own professional use, with end users behind it. That reading is reasonable but **UNVERIFIED**; no Anthropic page addresses solo developers specifically.
- **Nesting:** Cloudflare appears as a sub-processor of **both** AI providers, as well as being our own processor (Workers, D1, R2, Gateway).

## 4. Cloudflare AI Gateway: logging and caching

### Logging

- **On by default:** "Logs are enabled by default for each gateway." A log "can include the prompt, response, provider, timestamp, status, token usage, cost, duration, and user agent". Source: [Logging](https://developers.cloudflare.com/ai-gateway/observability/logging/).
- **Which retention applies depends on when the gateway was created:**
  - **New gateways:** "New AI Gateway customers who create their first gateway on or after September 24, 2026 follow Workers Logs pricing and retention." The Observability datasets table lists `ai-gateway` logs at **7 days**, and Cloudflare "plans to add configurable retention periods of 30, 90, and 365 days". Sources: [Logging](https://developers.cloudflare.com/ai-gateway/observability/logging/), [Datasets](https://developers.cloudflare.com/observability/logs/datasets/), [Observability pricing](https://developers.cloudflare.com/observability/pricing/).
  - **Older gateways:** "Legacy Logs persists stored logs until you delete them" (optional automatic deletion of the oldest logs at the storage limit). Source: [Legacy Logs](https://developers.cloudflare.com/ai-gateway/observability/logging/legacy-logs/).
  - **So ADR 0014's "short retention" is 7 days on a gateway created after 2026-09-24, and indefinite on an older one.**
- **Per-request headers:**
  - `cf-aig-collect-log: false` skips the whole log entry. The AI SDK's `collectLog: false` maps to this header ([AI SDK: Cloudflare AI Gateway](https://ai-sdk.dev/providers/community-providers/cloudflare-ai-gateway)).
  - `cf-aig-collect-log-payload: false`: "Payload storage is skipped. Metadata-only log entries are still saved" (tokens, model, cost, duration). This keeps cost visibility without storing CV text. **UNVERIFIED** whether `ai-gateway-provider` exposes it as an option; its documented options are `cacheKey`, `cacheTtl`, `skipCache`, `metadata`, `collectLog`, `eventId`, `requestTimeoutMs`, `retries`. A raw header may be needed.
- **Logpush overrides the headers:** "Logpush exports logs whether or not logs are turned on for the gateway. The `cf-aig-collect-log` and `cf-aig-collect-log-payload` headers do not change what Logpush exports. Exported logs include the encrypted request and response bodies, even when payload collection is turned off." Source: [Logpush](https://developers.cloudflare.com/ai-gateway/observability/logging/logpush/). **Don't configure Logpush on this gateway.**
- **Billing exception:** requests paid through **Unified Billing** "are always logged", though without bodies. ADR 0007 already rejected Unified Billing.
- **Location:** log storage location can't be chosen (§2).

### Caching

- **Off by default:** "Caching is disabled by default." A request is cached when the gateway's default caching is on, or when it carries `cf-aig-cache-ttl` (which "opts the request into caching even when caching is disabled on the gateway"). `cf-aig-cache-key` alone does not enable caching. Source: [Caching](https://developers.cloudflare.com/ai-gateway/features/caching/).
- **The cache key is exact match:** a SHA-256 of provider, endpoint, model, the provider auth header and the **full request body**. "Currently caching is supported only for text and image responses". Limits: cacheable request up to 25 MB, TTL up to 1 month ([Limits](https://developers.cloudflare.com/ai-gateway/reference/limits/)).
- **Does `collectLog: false` also exclude cache storage?** No documented link. The logging page says its headers "only control the logs that AI Gateway stores", and caching is its own setting. **With caching on, a CV call's response is stored in Cloudflare's cache for the TTL.** For import, that response is a `CvImportDraft` with name, email and phone. (Inference: the caching docs say "serving them directly from Cloudflare's cache", which implies storage.) Where the cache sits geographically is **UNVERIFIED**.
- **Hit rate for CV prompts:** exact-match keys over personal content mean a repeat only happens when the same user re-sends identical input, so the gain is small. An app-side cache keyed by `(task, prompt version, model, content hash)` in D1 (EU, [0003](../../adr/0003-d1-and-drizzle.md)) does the same job inside our own EU storage. Not a decision; listed as an option in Implications.

## 5. Files API vs inline

| | Anthropic | OpenAI |
|---|---|---|
| **Inline PDF** | `document` block, `source.type: "base64"`. Limits: 128 MB request on the first-party API, 600 pages (100 when the context window is under 1M). "Standard PDF (no passwords/encryption)". ZDR-eligible. "HIPAA eligibility applies to PDFs sent inline through the Messages API, not through the Files API." [PDF support](https://platform.claude.com/docs/en/build-with-claude/pdf-support), [eligibility table](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#feature-eligibility) | `input_file` with `file_data` (base64), in both Responses and Chat Completions; "The combined limit across all files in the request is 50 MB". [PDF files](https://developers.openai.com/api/docs/guides/pdf-files) |
| **Files API storage** | "Files persist until you delete them with the `DELETE /v1/files/{file_id}` endpoint or they reach their `expires_at`". Optional `expires_in_seconds` from 3,600 to 7,776,000 (1 h–90 d). After deletion, files "may persist in active Messages API calls", and deletion follows the 30-day data-retention policy. Expiry "is a lifecycle feature, not a guaranteed-deletion control … content may be retained for a limited period thereafter for safety review"; metadata stays visible up to 30 days. Files are workspace-scoped: "Any API key with access to a workspace can access any files uploaded to that workspace." Not ZDR-eligible. [Files API](https://platform.claude.com/docs/en/build-with-claude/files) | `/v1/files`: application state "Until deleted"; delete via API/dashboard or `expires_after`. Not ZDR-eligible. Under EU residency, regional storage but no regional processing. [Data controls](https://developers.openai.com/api/docs/guides/your-data) |
| **AI SDK default** | A `file` part with bytes goes inline as base64 ([AI SDK Anthropic](https://ai-sdk.dev/providers/ai-sdk-providers/anthropic)) | A `file` part with bytes goes inline; a string `file-…` id references the Files API ([AI SDK OpenAI](https://ai-sdk.dev/providers/ai-sdk-providers/openai)) |

- **The comparison:** inline adds nothing beyond each provider's default retention (§1). The Files API adds a persistent copy that must be deleted (one more deletion path for `purgeUser`, [0023](../../adr/0023-recruiter-sandbox-and-guest-lifetime.md)), and it isn't ZDR-eligible on either provider.
- **The benefit doesn't apply here:** the Files API pays off for large or reused files, but an import is one ≤ 5 MB, ≤ 10-page file used once ([0026](../../adr/0026-cv-content-schema-cloning-and-active-cv.md)), far below the inline limits.
- **Retries and fallback:** re-sending inline costs a re-upload of ≤ 5 MB. The original stays in our private EU R2 ([0005](../../adr/0005-private-r2-for-cv-files.md)) regardless.
- **Gateway size limit:** whether AI Gateway accepts a 5 MB base64 body (≈ 6.7 MB) is **UNVERIFIED** beyond the 25 MB *cacheable* request limit. Add it to the Phase 0 native-PDF spike.

## 6. What the privacy page must say under GDPR

### Legal source

GDPR Art. 13 (information to give when collecting data from the data subject), Art. 6(1) (legal bases), Art. 21 (right to object) and Art. 28 (processors), from [Regulation (EU) 2016/679](https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng). **Caveat:** EUR-Lex returned an empty page on 2026-12-23, so the article contents below were not re-read today; they are the long-standing text of the Regulation. EDPB [Guidelines 2/2019 on Art. 6(1)(b) for online services](https://www.edpb.europa.eu/our-work-tools/our-documents/guidelines/guidelines-22019-processing-personal-data-under-article-61b_en), final version 16 October 2019: the page was read, but the necessity test inside the PDF was **not**.

### Contents Art. 13 requires, applied to this processing

1. **Controller identity and contact:** the owner (a natural person running the app). No DPO is needed at this scale (UNVERIFIED as a legal conclusion).
2. **Purposes:** per AI feature, e.g. "to turn an uploaded CV into an editable draft", "to propose skills/wording/translation you then accept or reject", "to compare your CV against aggregated job-market data".
3. **Legal basis, per data-subject group** (an option set, not a decision):
   - **Members and guests: 6(1)(b), contract.** The user explicitly asks for each AI action, and the service they requested can't be performed without sending the text. Guidelines 2/2019 frame 6(1)(b) around what is necessary for the service the user requested; the exact test text was not re-read (above).
   - **Alternative: 6(1)(a), consent**, as a one-time opt-in to AI features per user, withdrawable. It needs a withdrawal path and a record of consent.
   - **6(1)(f), legitimate interest**, fits poorly for a user-initiated feature and brings an Art. 21 objection right with a balancing test.
   - **Owner:** their own data; no notice to self is required.
4. **Recipients (processors):**
   - Cloudflare (hosting, D1, R2, AI Gateway);
   - Anthropic Ireland, Limited / Anthropic, PBC;
   - OpenAI Ireland Ltd / OpenAI, L.L.C.;
   - GitHub, if OAuth sign-in is used (outside this ticket).
   - Say that the active provider is switchable (owner default plus the per-user override, [0021](../../adr/0021-roles-capabilities-and-invites.md)), so either AI provider may receive a request.
5. **Third-country transfers:** to the US, for both AI providers by default (§2). Safeguards: SCCs in each provider's DPA; Cloudflare also relies on the DPF. Name the safeguard and where to get a copy.
6. **Retention**, our side and the processors' side:
   - **Ours:** `cv_import` drafts cleared after 30 days ([0026](../../adr/0026-cv-content-schema-cloning-and-active-cv.md)); R2 originals until the CV or account is deleted ([0005](../../adr/0005-private-r2-for-cv-files.md)); `ai_usage` holds no content; guest accounts deleted 30 days after last activity ([0023](../../adr/0023-recruiter-sandbox-and-guest-lifetime.md)).
   - **Processors':**
     - Anthropic: up to 30 days, up to 2 years if flagged.
     - OpenAI: up to 30 days of abuse logs, plus ≥ 30 days of stored responses if `store` is left on.
     - Gateway logs: 7 days, or none if payload collection is off.
7. **Rights:**
   - access, rectification, erasure, restriction and portability (the app already has export and delete, [0018](../../adr/0018-core-data-model.md));
   - objection (Art. 21) **only if** a legal basis is 6(1)(e) or (f); under (b) or (a), the practical equivalent is not using the feature, or withdrawing consent;
   - complaint to the **Garante per la protezione dei dati personali**.
8. **Whether providing data is required:** AI features are optional; the CV editor works without them.
9. **Automated decision-making (Art. 22):** none. AI output is a proposal the user accepts item by item ([0017](../../adr/0017-skill-extraction-and-normalization.md), [0026](../../adr/0026-cv-content-schema-cloning-and-active-cv.md)). Saying so is good practice.

**Art. 28 processor contracts:** covered by the three DPAs (§3); executing OpenAI's form removes the ambiguity.

### Regulators

- **EDPB:** [AI Privacy Risks & Mitigations: Large Language Models](https://www.edpb.europa.eu/our-work-tools/our-documents/support-pool-experts-projects/ai-privacy-risks-mitigations-large_en) (Support Pool of Experts, April 2025; the PDF was **not** read in full). Per its page description it is a risk methodology that separates provider and deployer mitigations, including input minimisation and detection or anonymisation of sensitive data before it reaches an LLM. It is not a binding guideline. [Opinion 28/2024 on AI models](https://www.edpb.europa.eu/system/files/2024-12/edpb_opinion_202428_ai-models_en.pdf) concerns model training and anonymity, which doesn't apply here (no training).
- **Italian Garante:** no dedicated 2026 guidance on *using* generative-AI APIs was found (search of garanteprivacy.it). The [3 July 2026 Character.AI decision](https://www.garanteprivacy.it/home/docweb/-/docweb-display/docweb/10269571) (from the search result summary; the decision text was **not** read) sanctioned failures to inform users and an ineffective opt-out. That is a transparency point: disclose clearly and in Italian. **UNVERIFIED** beyond the summary.
- **Language:** the app is bilingual, so the privacy page must exist in **EN and IT** (inference from the Garante's transparency focus and the EN/IT standing preference; no specific rule was read).

## 7. Practical consequences: stripping contact details

There is no primary source on output quality; the following is reasoning from the schemas in [0026](../../adr/0026-cv-content-schema-cloning-and-active-cv.md). The EDPB LLM report (above) recommends minimising personal data in inputs.

| Feature | Strip `fullName` / `email` / `phone` / `links` / `city`? | Quality cost |
|---|---|---|
| Suggest skills, improve entry, market review | Yes, by construction: send only the entries, skills and `headline` | **None.** These fields don't inform the output. |
| Translate with AI | Yes: send only translatable text fields; copy name, email, phone and URLs in code | **None.** Copying in code is also more reliable than asking the model to leave them untouched. |
| Cover letter (if in scope) | Yes: placeholders such as `{{name}}`, filled in code | Negligible |
| **Import parsing, text path** (DOCX via mammoth; PDF with a text layer via unpdf) | Possible: extract email, phone and URLs locally by regex, replace them with placeholders, fill those `CvImportDraft.basics` fields from the regex results | **Low for email, phone and URLs** (regex reliable). **Higher for name and city**: no robust local extraction, and the name usually heads the document. Redacting it needs a heuristic (first line) or leaving it in. |
| **Import parsing, native-PDF path** (scanned or image-only PDFs, or by choice) | **Not feasible** without re-rendering the PDF. The model sees everything. | n/a: whole-document exposure is the price of the native path |

- **Residual leakage:** contact details inside free text (a summary saying "reach me at …") pass through unless the same regex runs over all text. That is cheap to do.
- **The trade:** stripping on the text path removes the most identifying fields (email, phone) from both providers' 30-day logs, at the cost of a local pre-extraction step and placeholder handling in `draftToContent`.

---

## Provider comparison table

What a **solo developer's pay-as-you-go account** gets, as of 2026-12-23.

| | Default retention | Training by default | ZDR availability | EU processing | DPA | Transfer mechanism | Cost / eligibility |
|---|---|---|---|---|---|---|---|
| **Anthropic Claude API** | Inputs and outputs deleted "within 30 days"; flagged content up to 2 years; Files API until deleted; Batch 29 days; schemas cached ≤ 24 h. Covered Models (Opus 5.6, Fable, Mythos) *require* 30-day retention plus safety review. | **No** (unless feedback or opt-in) | **SALES** (Legacy ZDR via sales; EFS in beta, by application). Covers Messages, inline PDF, structured outputs (qualified), caching; **not** Files or Batch. | **None.** Inference `global`/`us` only; workspace (storage) geo `us` only. | **DEFAULT**: incorporated in the Commercial Terms; Anthropic Ireland, Limited for EEA customers | SCCs (Module 2/3) + UK/Swiss addenda; DPF not mentioned (list UNVERIFIED) | Standard prices; `us` inference ×1.1; ZDR price not public |
| **OpenAI API** | Abuse logs "up to 30 days"; **Responses API stores responses ≥ 30 days unless `store: false`** (the AI SDK defaults `store` to `true`); Files and Batches until deleted; prompt-cache KV ≤ 24 h | **No** (since 2023-03-01, unless opt-in) | **SALES** ("prior approval"; ZDR or Modified Abuse Monitoring). Not for Files or Batches; CSAM-flagged file inputs kept regardless. | **SALES**: EU (EEA + CH) storage and processing on `eu.api.openai.com` for `gpt-6.2-sol` and `gpt-6-luna`; Files stored but not processed in the EU; system data (schemas) excluded | Incorporated in the Services Agreement (OpenAI Ireland Ltd for EEA) **plus** an "Execute DPA" form; whether self-serve must execute it is UNVERIFIED | SCCs (2021, Module 2) + UK Addendum; DPF not mentioned (list UNVERIFIED) | Standard prices; EU residency +10% for models released on or after 2026-03-05, eligibility via sales |
| **Cloudflare AI Gateway** (processor in the path) | Logs on by default: **7 days** for gateways created on or after 2026-09-24, **until deleted** for older ones; bodies skippable per request; **Logpush ignores the skip headers**; cache off by default, TTL 60 s–1 month when on | n/a (no model) | n/a. Per-request `cf-aig-collect-log` / `-payload: false` | **No**: no Regional Services, no log jurisdiction (CMB 🚧 with "Jurisdictional Restrictions (storage) options for Logs are not supported today") | **DEFAULT**: part of the Self-Serve Subscription Agreement | **DPF** (stated in the DPA) + SCCs | Included in Workers Paid; logs under Observability pricing |

---

## Implications for the AI feature catalogue (options, not decisions)

For [Decide the AI feature catalogue and its guardrails](../issues/29-ai-feature-catalogue-and-guardrails.md):

1. **`store` on OpenAI calls:**
   - (a) set `providerOptions.openai.store: false` on every call in `getModel`/the task wrapper, with a test asserting it;
   - (b) use `openai.chat()` (Chat Completions, which doesn't store by default for new organizations);
   - (c) leave the default (≥ 30 days of extra storage, to be disclosed).
2. **Contact details:**
   - (a) never send `basics` contact fields for non-import tasks (construct inputs from an allow-list);
   - (b) on import, also redact email, phone and URLs by regex on the text path;
   - (c) send everything and disclose.
3. **Gateway logging for CV calls:**
   - (a) `collectLog: false`, as ADR 0014 says (no cost visibility in Gateway);
   - (b) `cf-aig-collect-log-payload: false`, keeping token and cost metadata without bodies (needs a raw header if `ai-gateway-provider` lacks the option);
   - (c) payload logging on with 7-day retention, disclosed.
   - Any of them requires **no Logpush**.
4. **Caching CV prompts:**
   - (a) Gateway caching off for every CV task (the gateway default is off; never send `cacheTtl` on CV calls);
   - (b) an app-side cache in D1 keyed by `(task, prompt version, model, content hash)`, in our own EU storage, cleared with the CV or account;
   - (c) no cache at all, accepting re-billing on repeats.
5. **Files API vs inline:**
   - (a) inline base64 only, on both providers (smallest footprint, no extra deletion path, within limits);
   - (b) Files API with `expires_in_seconds: 3600` / `expires_after` plus an explicit delete. Little reason for (b) at ≤ 5 MB, single use.
6. **Model choice and retention:** keep CV tasks off Anthropic Covered Models (Opus 5.6, Fable, Mythos), or accept mandatory 30-day retention plus safety review for them. The current tiers (Sonnet 5.6, Haiku 5.5) aren't covered.
7. **EU processing:**
   - (a) accept US transfers under SCCs for both providers (DEFAULT, zero cost);
   - (b) apply for OpenAI EU residency (sales, +10%, and Gateway routing to `eu.api.openai.com` unverified), which would make the two providers unequal on residency, so the switch would also be a privacy switch;
   - (c) Anthropic has no EU option to pursue.
8. **No batch for CV features** (29-day or until-deleted storage, not ZDR-eligible).
9. **Legal basis per group:**
   - (a) 6(1)(b) for user-initiated AI actions, with no extra consent UI;
   - (b) a one-time consent toggle per user ("Use AI features"), withdrawable, which doubles as an "AI off" switch;
   - (c) a mix: (b) for import, which sends the whole document, and (a) for the rest.
10. **What the privacy page must list** (EN + IT):
    - purpose per feature, and legal basis per group;
    - the processors (Cloudflare, Anthropic, OpenAI) with their EEA entities;
    - that the provider is switchable;
    - the US transfers and their safeguards (SCCs; DPF for Cloudflare);
    - retention on our side and each processor's side (30 days, 2 years if flagged, Gateway 7 days or none);
    - no training by providers;
    - rights, including objection where relevant, and the Garante complaint route;
    - AI output is only a proposal (no Art. 22 decision).
11. **In-product disclosure:** a short line at each AI entry point (e.g. "Sends this text to Claude/OpenAI · Privacy") would carry the transparency point from the Character.AI decision into the UI. That belongs to [Prototype the AI features UI](../issues/31-prototype-ai-features-ui.md).
12. **Guest imports:** guests normally hold fictional data, but an import may be a recruiter's own real CV. Options: (a) treat it like member data; (b) add a notice on the import screen ("Don't upload a real CV to a demo account"); (c) disable import for guests (it is currently capped at 3).

## New Phase 0 checks

- **AI Gateway configuration on the deployed gateway:**
  - created on or after 2026-09-24, so it uses Workers Logs with 7-day retention, not Legacy Logs;
  - authentication on;
  - **Cache Responses off**;
  - **no Logpush job**.
- **What the logs actually contain:** a CV-shaped test call with `collectLog: false` leaves no log entry, and one with `cf-aig-collect-log-payload: false` (raw header if `ai-gateway-provider` has no option) leaves a metadata-only entry.
- **No caching on CV calls:** `cf-aig-cache-status` is absent or `MISS` on two identical CV calls.
- **OpenAI `store: false`:** an OpenAI call through `getModel` with `providerOptions.openai.store: false` cannot be retrieved afterwards (`GET /v1/responses/{id}` returns 404, or the dashboard doesn't list it). Without the flag, it can.
- **Inline PDFs through the Gateway:** a 5 MB PDF as an inline base64 `file` part goes through AI Gateway to both providers (request body ≈ 6.7 MB), extending ADR 0007's native-PDF spike.
- **Contracts and data controls (manual):**
  - execute OpenAI's DPA form and record the date;
  - note in the repo that Anthropic's DPA and Cloudflare's DPA apply through the accepted terms;
  - check the Anthropic Console Data privacy and retention pages and the OpenAI data-controls page show the default settings (no ZDR, API call logging "Enabled per call").

## Open questions / unverified

- DPF list status of Anthropic, OpenAI and Cloudflare: the official list renders client-side and couldn't be read.
- Whether OpenAI's DPA must be executed by a self-serve account or applies by reference alone.
- Whether `ai-gateway-provider` supports `cf-aig-collect-log-payload`, and whether the Gateway can route to `eu.api.openai.com`.
- Where Gateway's response cache is physically stored.
- The contradiction on Anthropic's API retention page ("not retained by default" vs "standard data retention … meets the 30-day requirement"); the privacy center's "within 30 days" is used.
- GDPR article text was not re-read today (EUR-Lex returned an empty page); EDPB Guidelines 2/2019 and the LLM report PDFs were not read in full; the Character.AI decision was seen only through a search summary.
- Whether a solo developer's portfolio app counts as "not for consumer use" under Anthropic's Commercial Terms.

## Sources (all read 2026-12-23)

Anthropic:
- https://platform.claude.com/docs/en/manage-claude/api-and-data-retention
- https://platform.claude.com/docs/en/manage-claude/data-residency
- https://platform.claude.com/docs/en/build-with-claude/files
- https://platform.claude.com/docs/en/build-with-claude/pdf-support
- https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data
- https://privacy.claude.com/en/articles/7996868-is-my-data-used-for-model-training
- https://www.anthropic.com/legal/commercial-terms
- https://www.anthropic.com/legal/data-processing-addendum
- https://trust.anthropic.com/subprocessors

OpenAI:
- https://developers.openai.com/api/docs/guides/your-data
- https://developers.openai.com/api/docs/guides/data-residency
- https://developers.openai.com/api/docs/guides/pdf-files
- https://openai.com/policies/data-processing-addendum/
- https://openai.com/policies/sub-processor-list/

Cloudflare:
- https://developers.cloudflare.com/ai-gateway/observability/logging/
- https://developers.cloudflare.com/ai-gateway/observability/logging/legacy-logs/
- https://developers.cloudflare.com/ai-gateway/observability/logging/logpush/
- https://developers.cloudflare.com/ai-gateway/features/caching/
- https://developers.cloudflare.com/ai-gateway/configuration/bring-your-own-keys/
- https://developers.cloudflare.com/ai-gateway/reference/limits/
- https://developers.cloudflare.com/ai-gateway/usage/providers/openai/
- https://developers.cloudflare.com/ai-gateway/usage/providers/anthropic/
- https://developers.cloudflare.com/observability/logs/datasets/
- https://developers.cloudflare.com/observability/pricing/
- https://developers.cloudflare.com/workers/observability/logs/workers-logs/
- https://developers.cloudflare.com/data-localization/compatibility/
- https://www.cloudflare.com/cloudflare-customer-dpa/

AI SDK:
- https://ai-sdk.dev/providers/ai-sdk-providers/openai
- https://ai-sdk.dev/providers/ai-sdk-providers/anthropic
- https://ai-sdk.dev/providers/community-providers/cloudflare-ai-gateway

Regulators and law:
- https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng (page served empty; article text not re-read)
- https://www.edpb.europa.eu/our-work-tools/our-documents/guidelines/guidelines-22019-processing-personal-data-under-article-61b_en
- https://www.edpb.europa.eu/our-work-tools/our-documents/support-pool-experts-projects/ai-privacy-risks-mitigations-large_en
- https://www.edpb.europa.eu/system/files/2024-12/edpb_opinion_202428_ai-models_en.pdf
- https://www.garanteprivacy.it/home/docweb/-/docweb-display/docweb/10269571 (search summary only)
- https://www.dataprivacyframework.gov/list (served without participant data)
