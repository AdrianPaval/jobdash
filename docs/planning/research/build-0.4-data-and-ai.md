# Research for build 0.4: data and AI checks

Researched 2026-12-26 against primary sources only: official docs, package source and type definitions. Extends research [04](04-ai-and-documents-on-workers.md), [05](05-skill-extraction-taxonomy.md) and [28](28-ai-privacy-terms.md), and checks ADRs [0007](../../adr/0007-ai-sdk-gateway-byok-spend-cap.md), [0017](../../adr/0017-skill-extraction-and-normalization.md), [0020](../../adr/0020-relevancy-and-market-fit-scoring.md) and [0027](../../adr/0027-ai-feature-catalogue-and-guardrails.md).

Markers:

- **SOURCE**: read in the published package or in the official page linked next to it.
- **PROBE**: run in a throwaway folder outside the repo, on Windows with Node 22.23 and `wrangler dev`. A tiny Worker, local D1 and local Workflows, with the AI providers **mocked**. No real AI call, no remote D1, no OpenNext build.
- **UNVERIFIED**: inferred, or no primary source confirms it. Section 9 lists the live checks.

Versions: `ai` 7.1.20, `@ai-sdk/anthropic` 4.0.128, `@ai-sdk/openai` 4.0.144, `@ai-sdk/provider-utils` 5.0.99, `ai-gateway-provider` 4.0.2, `wrangler` 4.177.0, `workerd` 1.20261217.1, `agents` 0.38.1, `cloudflare` 7.5.0 (REST types only).

## Summary: what changes the build
1. **`ai-gateway-provider` is deprecated and can't do batch.** Cloudflare now points to `createAI` from `agents`, which has no batch support either (SOURCE). ADR 0007 needs an amendment (§3).
2. **Simplest replacement: the official providers plus a small custom `fetch`** that sends every call to the gateway. One arrangement covers normal and batch calls. Removing the wrapper gives ADR 0017's "direct to the provider" fallback (§3, PROBE with mocks).
3. **Setting only `baseURL` breaks Anthropic batch results.** The SDK downloads from the absolute `results_url` on `api.anthropic.com` and drops the API key, because the host differs. Submit and poll work, then results fail with 401 (SOURCE, PROBE) (§1).
4. **AI SDK batch runs on workerd for both providers**, including the OpenAI multipart upload and Zod output (PROBE with mocks). The real APIs are untested (§1).
5. **No Cloudflare page says whether batch or file routes pass through AI Gateway.** Only a live call can tell (§2).
6. **`startBatch` is not idempotent.** It has no key and no retry. A Workflow step that retries after a lost response can pay for a second batch (§1, §8).
7. **A gateway spend cap isn't a hard cap.** Policies fail open, lag by up to 15 minutes, and need token usage in the response, which a batch submit doesn't have. Provider limits and our ledger are the real caps for batch (§4).
8. **New gateways may route Claude requests to Google Vertex AI by default.** Turn Multi-Provider Routing off, and turn "Require provider credentials" on (§4).
9. **OpenAI's project limit blocks only with "Enforce a hard limit" on.** Without it, it only sends alerts (§5).
10. **D1 `batch()` is a transaction.** ADR 0020's "D1 has no transactions" is only true for interactive ones. A zero-row `INSERT … SELECT` doesn't abort the batch (PROBE) (§7).
11. **Reserve, sleep, settle works exactly once** with a fixed reservation id and guarded writes, even when each step crashes after its commit (PROBE, local) (§8).
12. **`wrangler workflows instances describe` prints step results by default.** The repo is public, so steps must return only counts and ids (§8).

## 1. AI SDK batch
SOURCE: `ai` `src/batch/*.ts` and `docs/03-ai-sdk-core/42-batch.mdx`; `@ai-sdk/anthropic` `src/anthropic-batch.ts`; `@ai-sdk/openai` `src/openai-batch.ts`; `@ai-sdk/provider-utils` `src/get-from-api.ts`.

The docs say batch "is experimental and the API may change in patch releases", so pin exact versions.

| Export from `ai` | Main input | Returns |
| --- | --- | --- |
| `experimental_startBatch` | `provider`, `requests`, `output?`, `providerOptions?`, `headers?`, `timeout?`, `abortSignal?`, `webhookUrl?` | `{ version: 2, id, provider, status, rawStatus, requestCounts?, expiresAt?, warnings, … }` |
| `experimental_getBatchStatus` | `provider`, `batch`, `maxRetries?` | the same status fields |
| `experimental_getBatchResults` | `provider`, `batch`, `output?`, `tools?`, `maxRetries?` | a promise of an async iterable of items |
| `experimental_cancelBatch` | `provider`, `batch` | status |
| `experimental_listBatches` | `provider`, `limit?`, `cursor?` | recent batches |

```ts
import {
  experimental_startBatch as startBatch,
  experimental_getBatchStatus as getBatchStatus,
  experimental_getBatchResults as getBatchResults,
  Output,
} from "ai";

const provider = anthropic; // or openai; always pass it, see below
const output = Output.object({ schema });

const started = await startBatch({
  provider,
  output,
  requests: ads.map((ad) => ({
    id: ad.id, // comes back on the result
    type: "text",
    model: "claude-haiku-5-5", // or "gpt-6-luna"
    instructions,
    prompt: ad.text,
    maxOutputTokens: 1000,
    providerOptions: { anthropic: { effort: "low" } }, // or { openai: { reasoningEffort: "none" } }
  })),
});
const batch = { version: started.version, id: started.id, provider: started.provider };

const { status } = await getBatchStatus({ provider, batch }); // pending | completed | failed
for await (const item of await getBatchResults({ provider, batch, output })) {
  // item.id, item.status, item.output or item.outputError, item.usage
}
```

- **Always pass `provider`.** Without it the SDK uses the global default, which is Vercel's own gateway.
- **The handle is plain JSON** (`{ version, id, provider }`), so it can be a Workflow step result and be used in a later step (SOURCE, PROBE after a JSON round trip). `provider` must match: `anthropic.batch` or `openai.batch`. It changes if the provider gets a custom `name`.
- **Item status** is `succeeded`, `failed`, `cancelled` or `expired`. Order isn't guaranteed: match by `id`.
- **A schema mismatch isn't a failed item.** The status stays `succeeded`, `outputError` is set and `usage` is still there (PROBE). Pass the same `output` to start and to results.
- **Usage is per item.** There is no batch total and no cost, so settle by adding up the items.
- **An expired OpenAI batch reports `failed`**, but its finished items can still be read. Read results before giving up.
- **`startBatch` has no `maxRetries`** and doesn't retry. The other calls do.

| | Anthropic | OpenAI |
| --- | --- | --- |
| Request id | `^[A-Za-z0-9_-]{1,64}$` | no such pattern in the package |
| Models per batch | Can be mixed | One |
| API | Messages, text only | Responses |
| Submit | `POST {baseURL}/messages/batches` | `POST {baseURL}/files` (multipart), then `POST {baseURL}/batches` |
| Poll | `GET {baseURL}/messages/batches/{id}` | `GET {baseURL}/batches/{id}` |
| Results | `GET` on the batch, then on its absolute `results_url` | `GET {baseURL}/files/{id}/content` |
| File life | None used | Input 48 h by default. Set with `inputFileExpiresAfter` and `outputFileExpiresAfter` |

**Custom `baseURL`, `headers` and `fetch`** are honoured on every call, with one exception. Anthropic's `results_url` is absolute ([retrieve a batch](https://platform.claude.com/docs/en/api/messages/batches/retrieve)). If its origin differs from `baseURL`, the SDK drops all headers, the key included, but it still uses the custom `fetch`. PROBE:

| Setup | Results call | Outcome |
| --- | --- | --- |
| `baseURL` set to the gateway | `api.anthropic.com`, no key and no gateway headers | 401 from the mock |
| Default `baseURL`, routing in `fetch` | gateway URL, all headers | Works |

**workerd:** the batch code uses no `fs` or other Node import, only web `Blob`, `FormData` and streams. Start, status and results ran in `wrangler dev` for both providers (PROBE with mocks).

## 2. AI Gateway and batch
- **Batch pass-through: UNVERIFIED.** The gateway docs, limits, troubleshooting and changelog don't mention `/messages/batches`, `/files` or `/batches`. Nor do they say it's blocked.
- **Multipart:** the only statement is for the `createAI` binding route: "Multipart bodies, such as file uploads for transcription, work" ([AI SDK in Agents](https://developers.cloudflare.com/agents/models/ai-sdk/)).
- **Base URLs** ([Anthropic](https://developers.cloudflare.com/ai-gateway/usage/providers/anthropic/), [OpenAI](https://developers.cloudflare.com/ai-gateway/usage/providers/openai/)):

| Provider | Gateway URL | Replaces |
| --- | --- | --- |
| Anthropic | `https://gateway.ai.cloudflare.com/v1/{account}/{gateway}/anthropic` | `https://api.anthropic.com` |
| OpenAI | `https://gateway.ai.cloudflare.com/v1/{account}/{gateway}/openai` | `https://api.openai.com/v1` |

- **The Anthropic one needs `/v1` added for the AI SDK**, which only appends `/messages`. Cloudflare's own example passes `getUrl("anthropic")` as it is. In the probe that called `/anthropic/messages/batches`, without `/v1`. Whether the gateway accepts that is UNVERIFIED.
- **Cost and caps:** cost needs token counts and a model name in the response ([costs](https://developers.cloudflare.com/ai-gateway/observability/costs/)). A submit or poll response has no token counts, so batch spend probably isn't costed or capped (UNVERIFIED).
- **Logs:** by default the gateway stores request and response bodies. For batch that means the ads and the results. Send `cf-aig-collect-log-payload: false` where ADR 0027 asks for it.

## 3. How the app should reach the gateway

**`ai-gateway-provider` 4.0.2** (SOURCE: `dist/index.mjs`, `dist/index.d.mts`, README):
- Marked `@deprecated`. The docs say: "The `ai-gateway-provider` package is deprecated. Use `createAI` instead." ([Vercel AI SDK integration](https://developers.cloudflare.com/ai-gateway/integrations/vercel-ai-sdk/))
- It intercepts the model's `fetch`, captures the request, posts it to the universal endpoint (binding or REST) and replays the answer.
- It handles language model calls only and expects a JSON body, so polls and multipart can't pass. **No batch.**
- It has no option for the payload-log header. A header set on the provider itself should be forwarded (UNVERIFIED).

**`createAI`** (`agents/models/ai-sdk`, SOURCE): takes the `AI` binding, needs no gateway token, and accepts `headers`. By default it strips the provider key; `vendorKey: "request"` forwards ours. Its source has no batch support, and `agents` brings many dependencies.

**Recommended: official providers with a custom `fetch`.** The provider keeps its default `baseURL`, so its Anthropic results call keeps the key.

```ts
const viaGateway: typeof fetch = (input, init = {}) => {
  const url = String(input instanceof Request ? input.url : input)
    .replace("https://api.anthropic.com/", `${gatewayUrl}/anthropic/`)
    .replace("https://api.openai.com/v1/", `${gatewayUrl}/openai/`);
  const headers = new Headers(init.headers);
  headers.set("cf-aig-authorization", `Bearer ${gatewayRunToken}`);
  headers.set("cf-aig-collect-log-payload", "false");
  return fetch(url, { ...init, headers });
};
const anthropic = createAnthropic({ apiKey, fetch: viaGateway });
```

PROBE: all batch URLs, methods, bodies and headers came out right for both providers. Refuse any URL that matches neither host, so nothing leaves by accident.

**Where the provider key lives** ([BYOK](https://developers.cloudflare.com/ai-gateway/configuration/bring-your-own-keys/)):

| Option | For | Against |
| --- | --- | --- |
| Worker secret, sent on each request | Works with and without the gateway, one code path | The app holds the key |
| Stored in the gateway (Secrets Store) | The app never holds the key | Used only if the request has no provider auth header, and the AI SDK insists on a key. Any account-wide Run token can spend it. No direct fallback |

The Worker secret is simpler and keeps the fallback.

## 4. AI Gateway settings
Dashboard: **AI > AI Gateway > Create Gateway**, then the gateway's **Settings**. API: `POST /accounts/{account_id}/ai-gateway/gateways`, then `PUT …/gateways/{id}` to change it. Field names are from `cloudflare` 7.5.0, `src/resources/ai-gateway/ai-gateway.ts`.

| Setting | Wanted | API field | Notes |
| --- | --- | --- | --- |
| Authentication | On | `authentication` | On by default. `false` returns 400 |
| Cache Responses | Off | `cache_ttl: 0`, `cache_invalidate_on_update` | Off by default. A `cf-aig-cache-ttl` header still opts in, so never send it |
| Require provider credentials | On | `byok_only: true` | Stops a fallback to Cloudflare's Unified Billing |
| Multi-Provider Routing | Off | `multiprovider_enabled: false` | **On by default for gateways created from 2026-12-09.** Claude may go to Google Vertex AI ([docs](https://developers.cloudflare.com/ai-gateway/features/routing/multi-provider-routing/)). Its effect on provider-native URLs is UNVERIFIED |
| Collect logs | On, payload off by header | `collect_logs` | Without the payload, metadata stays |
| Logpush | Never | `logpush: false` | It exports bodies even with payload logging off |
| Rate limit | Low | `rate_limiting_limit`, `rate_limiting_interval`, `rate_limiting_technique` | `fixed` or `sliding` |
| Retry requests | Off | `retry_max_attempts` | Off by default. A retry could submit a batch twice |
| Spend cap | See below | Policies | `spend_limits` is deprecated |

**Log retention** depends on the account's **first** gateway, not on each one. If that was created on or after 2026-09-24, logs go to Workers Logs: 7 days at most, 256 KB per log. Older accounts keep legacy logs until they are deleted ([logging](https://developers.cloudflare.com/ai-gateway/observability/logging/)). Check for an old gateway first.

**Spend cap** ([policies](https://developers.cloudflare.com/ai-gateway/features/policies/)): Gateway > **Policies > Add policy** > Everyone > All models and providers > Allow until capped > amount in USD > Monthly > **Stage policy > Publish changes**. API: `POST …/gateways/{id}/policies` with
```json
{ "name": "Everyone spend cap", "actor": "company:all", "resource": {}, "condition": "true",
  "action": { "type": "limit", "amount": 5, "period": "monthly", "technique": "named-interval",
              "alerts": [{ "percentage": 50 }, { "percentage": 80 }] } }
```
- Over the cap: 429. Once a policy exists, a request that matches none gets 403, so cover all models.
- It counts per gateway and resets by UTC calendar month. It can take 15 minutes to apply and can overshoot.
- **"Failures allow traffic"**, and models without a known price don't count.
- It also applies when we send our own provider key.

**Tokens:**
- The `AI` binding is authenticated already. A plain `fetch` to `gateway.ai.cloudflare.com` needs `cf-aig-authorization: Bearer <token>`, also when the URL comes from `getUrl()`.
- Use the gateway's **Settings > Create token for this gateway**: Run permission, that gateway only.
- Account-wide permissions are `AI Gateway Read`, `Run` and `Edit`. Read can see log bodies, so the app must not have it.

## 5. Provider side: keys and hard caps

**Anthropic**
1. [Billing](https://platform.claude.com/spending/billing): buy credits. **Minimum $5** ([pricing](https://platform.claude.com/docs/en/about-claude/pricing)). Leave auto-reload off. Credits expire after one year and aren't refundable ([payment help](https://support.claude.com/en/articles/8977456-how-do-i-pay-for-my-api-usage)).
2. [Workspaces](https://platform.claude.com/settings/workspaces) > **Create workspace**, one for production and one for evaluation.
3. [Spend limits](https://platform.claude.com/spending/spend-limits) > **Workspace limits** > pick the workspace > **Set limit** next to Monthly spend limit ([workspaces](https://platform.claude.com/docs/en/manage-claude/workspaces)).
4. [API keys](https://platform.claude.com/keys/api-keys) > **Create key**. Linked account: yourself, or a service account for an unattended app. **Scope: that one workspace.** The expiry can't be changed later. The key is shown once ([get a key](https://platform.claude.com/docs/en/get-api-key)).

Above the limit the API returns 400 "You have reached your specified … API usage limits". Batches "might go slightly over" the workspace limit ([batch processing](https://platform.claude.com/docs/en/build-with-claude/batch-processing)). With auto-reload off, the credit balance is a second cap.

**OpenAI**
1. Billing: **minimum $5**, default $10. **Auto-reload is on by default during setup: turn it off** before confirming. Credits expire after one year ([prepaid billing](https://help.openai.com/en/articles/8264644-setting-up-and-managing-prepaid-api-billing)).
2. Project selector > **Create project** ([projects](https://help.openai.com/en/articles/9186755-managing-projects-in-the-api-platform)).
3. Project > **Limits** > Monthly spend limit > amount > **turn on "Enforce a hard limit"** > Save ([spend limits](https://developers.openai.com/api/docs/guides/spend-limits)). This switch is the one that blocks. A key can have its own hard limit too.
4. Project > **Limits > Model usage**: allow only `gpt-6-luna` and the other models we use.
5. Project > **API keys > Create new secret key** > Permissions **Restricted** ([key permissions](https://help.openai.com/en/articles/8867743-assign-api-key-permissions)): Responses write, Files write, Batch write, all others None. Batch write already includes files, model listing and model requests ([permissions](https://developers.openai.com/api/docs/guides/rbac)). The exact labels in the key dialog are UNVERIFIED.

Above the limit the API returns 429 `project_spend_limit_exceeded`. It isn't instant.

## 6. Models, prices and batch limits
Prices are USD per million tokens. SOURCE: [Claude pricing](https://platform.claude.com/docs/en/about-claude/pricing), [gpt-6-luna](https://developers.openai.com/api/docs/models/gpt-6-luna), [OpenAI pricing](https://developers.openai.com/api/docs/pricing).

| | `claude-haiku-5-5` | `gpt-6-luna` |
| --- | --- | --- |
| Standard, input / output | $0.10 / $0.50 | $0.10 / $0.50 |
| Batch, input / output | $0.05 / $0.25 | $0.05 / $0.25 |
| Higher price starts at | 100K prompt tokens (5x) | 272K input tokens (2x input, 1.5x output) |
| Batch limits | 100,000 requests or 256 MB | 50,000 requests, 200 MB |
| Turnaround | Most under 1 hour, expires at 24 h | 24 h window, no typical time given |
| Minimum batch size or charge | None documented | None documented |
| Unfinished requests | Expired and errored ones aren't billed | Finished ones are billed even if the batch expires |
| Reasoning default | Adaptive thinking on, effort `medium` | `medium` |
| Turn reasoning down | `anthropic: { effort: "low" }` or `{ thinking: { type: "disabled" } }` | `openai: { reasoningEffort: "none" }` |

- **Example:** 1,000 ads with 2,000 input and 500 output tokens each cost about $0.23 by batch, on either model. A check with ten ads costs well under one cent.
- **Reasoning is billed as output.** Set it explicitly, or the estimate is wrong. Haiku accepts `disabled` only at effort `high` or lower.
- **Structured output works in batch** for both, by documentation. The SDK sent the JSON Schema and the reasoning options in each request (PROBE with mocks).
- **Data kept by the provider:** Anthropic keeps batch results for 29 days and has a delete endpoint. OpenAI files follow their expiry. Another reason to send only job ads by batch.
- **ADR 0027 hooks:** the SDK catalogues know `claude-sonnet-5-6`, `claude-haiku-5-5` and `gpt-6-luna`. Anthropic's `schema_enforcement_failed` stop maps to finish reason `error` (SOURCE: `map-anthropic-stop-reason.ts`). How it reaches `streamText` callers is UNVERIFIED.

## 7. D1
SOURCE: D1 docs, [limits](https://developers.cloudflare.com/d1/platform/limits/), [pricing](https://developers.cloudflare.com/d1/platform/pricing/), [return object](https://developers.cloudflare.com/d1/worker-api/return-object/), [`batch()`](https://developers.cloudflare.com/d1/worker-api/d1-database/).

**Reading the numbers**
- `meta.duration` and `meta.timings.sql_duration_ms`: SQL time only, in ms, **without network time**. Also measure the whole call from the Worker.
- `meta.rows_read`: rows **scanned**, not returned. `rows_written` includes index rows.
- Local figures are rounded to whole ms (PROBE). Judge latency on remote only.
- After the seed run `PRAGMA optimize`, then `EXPLAIN QUERY PLAN` on the real query.

**Limits**

| Limit | Value |
| --- | --- |
| Bound parameters per statement | 100. 101 fails with "too many SQL variables" (PROBE) |
| SQL statement | 100 KB |
| Row, string or BLOB | 2 MB |
| Query time | 30 s |
| Import file | 5 GiB |

These apply to each statement inside a `batch()` as well.

**`json_each` gets around the 100 parameters:** `WHERE id IN (SELECT value FROM json_each(?1))` with one JSON array worked with 5,000 ids (PROBE, [docs](https://developers.cloudflare.com/d1/sql-api/query-json/)).

**`batch()` is one transaction.** The docs: "If a statement fails or D1 cannot commit the transaction, none of the changes in the batch take effect." PROBE, local:

| Case | Result |
| --- | --- |
| A later statement fails | The earlier insert is rolled back |
| `INSERT … SELECT … WHERE 0`, then a normal insert | **No abort.** `changes` is 0, then 1 |
| Second statement guarded by `WHERE changes() > 0` | Runs only if the first one wrote a row |
| 20 reservations of 100 at once, cap 550 | Exactly 5 accepted |
| Foreign key to a missing row | Refused. Enforcement is on by default |

So a capped insert that writes nothing doesn't protect the statements after it. Guard each one, or have it select from the row that should exist.

**Cost of the seed.** Workers Paid includes 25 billion rows read and 50 million rows written each month, then $0.001 and $1.00 per million. Storage: 5 GB, then $0.75 per GB-month.

| Part | Rows written, assumed indexes |
| --- | --- |
| 20,000 jobs, 4 indexes | ~100,000 |
| 200,000 `job_skill`, 1 extra index | ~400,000 |
| FTS5 index | At least 20,000. Local D1 counts one per row (PROBE); remote is UNVERIFIED |
| Deleting it all | About the same again |

That is 1 to 2 million, inside the included amount: **$0** if the month's quota isn't used up. A scan of all 200,000 rows costs 200,000 rows read, so it's a speed problem and not a price problem.

**Loading and removing it**
- `wrangler d1 execute <db> --remote --file=seed.sql` warns that the database "will be unavailable to serve queries" during the import (SOURCE: `wrangler-dist/cli.js`). Fine for preview, never for production.
- Write and delete in chunks of about 1,000 rows. The docs warn that one statement changing hundreds of thousands of rows can exceed limits.
- D1 runs one query at a time per database. Read replicas are used only through the Sessions API. Compare local and remote with that in mind.

## 8. Workflows
SOURCE: [limits](https://developers.cloudflare.com/workflows/reference/limits/), [rules](https://developers.cloudflare.com/workflows/build/rules-of-workflows/), [sleeping and retrying](https://developers.cloudflare.com/workflows/build/sleeping-and-retrying/), [Wrangler commands](https://developers.cloudflare.com/workflows/reference/wrangler-commands/), `wrangler-dist/cli.js`.

- **Step result:** saved, 1 MiB at most (more only as a stream). Store the AI results in D1 and return counts.
- **Sleep:** up to 5 years. It uses no CPU and doesn't count towards concurrency. 24 hours of polls every 30 minutes is about 100 steps, far below the default 10,000.
- **State:** memory is lost while it sleeps. Keep state in step results or D1.
- **Retries:** by default 5, starting at 10 s with exponential backoff, and 10 minutes per attempt. Throw `NonRetryableError` to stop.
- **A step can run again after its work was committed.** The docs warn of this and ask for a check before any call that isn't idempotent.

**Reserve before the sleep, settle after it, exactly once**
```sql
-- reserve: ?1 = instanceId + ":" + batch key, ?2 = estimate, ?3 = cap
INSERT INTO ledger (id, day, reserved, status)
SELECT ?1, ?4, ?2, 'reserved'
WHERE (SELECT coalesce(sum(coalesce(actual, reserved)), 0) FROM ledger WHERE day = ?4) + ?2 <= ?3
ON CONFLICT (id) DO NOTHING;

-- settle
UPDATE ledger SET status = 'settled', actual = ?2 WHERE id = ?1 AND status = 'reserved';
```
1. **The id is fixed**, never random inside the step, so a second run hits the same row.
2. **After the reserve, read the row back.** Zero changes means either "over the cap" or "already reserved by an earlier attempt". Only the row tells them apart.
3. **Settle in the same `batch()` as the results.** A second settle changes nothing.
4. **Sweep old reservations**, for a Workflow that dies while it sleeps.

PROBE, local: both steps were made to crash after their commit. The second attempts reported 0 changes, and the ledger ended with one row, settled at the real cost. The columns are only an example.

**Submitting the batch can't be made exactly once.** Use `retries: { limit: 0 }` on that step, or look in `listBatches` before a second attempt. Save the batch id at once. If the result is unknown, keep the full reservation: this overstates the spend, which is the safe side.

**Starting and reading it from the command line**
```sh
npx wrangler workflows trigger <name> '{"size":10}' --id check-1
npx wrangler workflows instances describe <name> check-1 --no-step-output
```
- **`describe` prints step results** by default, cut at 5,000 characters each. `--json` prints the raw answer and doesn't apply `--no-step-output` (SOURCE). In the probe `--no-step-output` hid the results but still showed **error messages**, so keep private text out of those too.
- **Locally:** add `--local --port 8787` while `wrangler dev` runs (PROBE).
- **From GitHub Actions:** a `workflow_dispatch` job with `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. Pass inputs through `env`, not straight into the script. The smallest token permission for a trigger is UNVERIFIED: the permissions page lists no Workflows entry.
- **Price:** 500,000 steps a month are included ([pricing](https://developers.cloudflare.com/workflows/reference/pricing/)).

## 9. Left for a live check

**Gateway and batch**
1. Does the gateway pass `POST` and `GET` on `/anthropic/v1/messages/batches`, and the `/results` download?
2. Does it pass `/openai/files` (multipart), `/openai/batches` and `/openai/files/{id}/content`?
3. Does it change `results_url` in the answer?
4. Does a batch call show a cost, count towards a Policy, or get blocked by one?
5. Does `cf-aig-collect-log-payload: false` keep batch bodies out of the logs, on submit and on results?
6. Does Multi-Provider Routing touch provider-native URLs? Check that it's off either way.

**Models**

7. Real batch on deployed workerd for both providers: turnaround, any hidden minimum, real usage against the estimate.
8. `streamText`, `Output.object` and `elementStream` through the gateway from a deployed Worker and from the OpenNext build.
9. Effort `low` and `reasoningEffort: "none"` accepted by the real APIs, and the `schema_enforcement_failed` path.

**D1 and Workflows**

10. The job-match query on remote D1 with the seed: SQL time, whole call time, rows read.
11. Rows written by FTS5 on remote.
12. Reserve and settle on a deployed Workflow, with a real sleep.
13. The smallest API token permission that can trigger and describe a Workflow.

**Accounts**

14. Whether the Cloudflare account has a gateway from before 2026-09-24.
15. The resource names in OpenAI's restricted key dialog.
