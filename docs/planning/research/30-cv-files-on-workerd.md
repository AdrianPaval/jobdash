# Research 30: CV files on workerd (validation, extraction, limits)

Researched 2026-12-24 against primary sources: Cloudflare, Next.js, Anthropic and OpenAI docs; the published source of `unpdf`, pdf.js, `mammoth`, `fflate`, `jszip`, `file-type`, `next`, `@opennextjs/aws` and the AI SDK providers; Microsoft's Open XML and Open Specifications docs; ISO 32000-1.

Markers:
- **MEASURED**: run locally on 2026-12-24 in a throwaway folder, with small generated fictional files. "workerd" means `wrangler dev --local` 4.177.0, compatibility date 2026-12-01, `nodejs_compat`, a plain Worker (**not** OpenNext). Local workerd is not evidence for production CPU or memory enforcement.
- **SOURCE**: read in the published package or repository source, not in documentation.
- **UNVERIFIED**: no primary source was found, or it needs a deployed Worker or a paid call.

Ticket: [Decide the CV import pipeline](../issues/30-cv-import-pipeline.md). Extends [research 04](04-ai-and-documents-on-workers.md) §1 and §7 and [research 28](28-ai-privacy-terms.md) §5.

## Summary

- **Both libraries run on workerd.** `unpdf` 3.1.0 and `mammoth` 1.13.1 extracted text in local workerd (MEASURED). This closes research 04's "mammoth UNVERIFIED on workerd" for a plain Worker; inside an OpenNext bundle it is still unverified.
- **Mammoth loses contact details.** It never reads Word headers or footers, and it drops text boxes that have no VML fallback. `extractRawText` also drops link targets and joins lines split by a soft line break. Use `convertToHtml` rather than `extractRawText`, and read `word/header*.xml` and `word/footer*.xml` ourselves.
- **unpdf loses link targets from its text.** `extractText` returns "LinkedIn", not the URL. `extractLinks` returns the URLs and `mailto:` addresses.
- **Hidden text survives.** White, tiny and invisible (render mode 3) text all come out as normal text, so extraction is no defence against prompt injection.
- **A 200-character threshold alone is not enough.** A PDF with a missing or broken ToUnicode map gave thousands of characters, all garbage. Add a check on the share of control, private-use and replacement characters.
- **Encrypted PDFs split in two.** A PDF that needs a password to open throws `PasswordException` (code 1). An owner-password-only PDF opens normally in unpdf. Anthropic's docs say "no passwords/encryption", so do not count on the native fallback for either kind.
- **PDF page count is cheap and exact; DOCX page count is not possible without layout.** Use a character cap for DOCX, plus `<Pages>` as a hint.
- **Limits are not the problem.** The body limit is 100 MB on Free/Pro zones, CPU is 30 s by default (5 min max), and a 10-page text PDF extracts in well under a second locally. The traps are Next's **1 MB Server Action limit** and the **30-second `waitUntil` window** after a client disconnects.
- **Workflow state is stored data.** Step returns and event payloads persist for 7 days by default on Paid (30 for Workflows created before the change). Pass ids only, return no CV text, and call `instance.delete()` or set a short retention. Workflows also supports `jurisdiction: "eu"`, fixed at creation.
- **Native PDF stays cheap on Haiku 5.5.** The documented ceiling is about 46K tokens for 10 pages, under the 100K threshold.

## 1. Workers, Next.js and OpenNext limits

| Limit | Value | Source |
|---|---|---|
| Request body | By **zone** plan: Free and Pro 100 MB, Business 200 MB, Enterprise up to 5 GB; over it, a 413 | [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) |
| CPU per HTTP request (Paid) | 30 s default, 5 min maximum (`limits.cpu_ms`); over it, Error 1102 | same |
| Memory | 128 MB **per isolate**, shared by concurrent requests, WASM included | same |
| Wall clock (HTTP) | No limit while the client stays connected | same |
| Client disconnects | Tasks "may be canceled"; `waitUntil()` extends work by up to **30 s**, shared across all calls | same, [Context](https://developers.cloudflare.com/workers/runtime-apis/context/#waituntil) |
| Subrequests (Paid) | 10,000 per invocation; no time limit on one subrequest | [Workers limits](https://developers.cloudflare.com/workers/platform/limits/#subrequests) |
| Connections | 6 waiting for response headers at once; extra ones queue | same |
| Runtime updates | Running requests get up to 20 minutes to finish | same |

- **`request.signal`** fires `abort` on client disconnect for compatibility dates from **2026-11-17**; earlier dates need `enable_request_signal`. Work is only cancelled if you pass the signal on. [Compatibility flags](https://developers.cloudflare.com/workers/configuration/compatibility-flags/#enable-requestsignal-for-incoming-requests)
- **Server Actions** default to a **1 MB** body, set with `experimental.serverActions.bodySizeLimit`. It counts the raw multipart body, so allow 10–20 KB of overhead. [Next.js serverActions](https://nextjs.org/docs/app/api-reference/config/next-config-js/serverActions)
  - The check runs inside Next's own action handler and throws a 413 (SOURCE: `next` 16.5.3, `action-handler.js`), so it should apply unchanged on OpenNext. **UNVERIFIED** on a deployed build.
- **Route handlers** do not go through that check: the limit lives only in the Server Action handler (SOURCE). We must enforce our own size limit there.
- **Next proxy (middleware) buffering**: when a proxy is used, Next buffers the body up to `proxyClientMaxBodySize`, 10 MB by default. Over it, the handler gets a **truncated body and no error**. A 5 MB file is under the default. [proxyClientMaxBodySize](https://nextjs.org/docs/app/api-reference/config/next-config-js/proxyClientMaxBodySize). Whether OpenNext applies it is **UNVERIFIED**.
- **OpenNext buffers every non-GET body** in memory with `Buffer.from(await event.arrayBuffer())` before Next sees it (SOURCE: `@opennextjs/aws` `converters/edge.js`, installed by `@opennextjs/cloudflare` 1.21.2). So:
  - streaming the upload to R2 from a Next route does not save memory;
  - an oversized body is already in memory when our code runs. A `Content-Length` check in a custom Worker entry would be the only earlier point.
- **OpenNext passes `request.signal`** into its handler and wraps the handler in `ctx.waitUntil` (SOURCE: its `worker.js` template and `cloudflare-node.js`). After a disconnect, a synchronous import therefore has at most 30 seconds left.

## 2. Workflows

| Item | Value | Source |
|---|---|---|
| Event payload | 1 MiB | [Workflows limits](https://developers.cloudflare.com/workflows/reference/limits/) |
| Step return | 1 MiB (non-stream); `ReadableStream` for more | same |
| State per instance (Paid) | 1 GB | same |
| Step CPU / wall | 30 s default, up to 5 min / unlimited | same |
| Step defaults | 5 retries after the first attempt, 10 s delay, exponential, **10-minute timeout per attempt** | [Sleeping and retrying](https://developers.cloudflare.com/workflows/build/sleeping-and-retrying/) |
| Stop retrying | throw `NonRetryableError` | same |
| Retention of finished instances (Paid) | **7 days** default, up to 30; Workflows created before the change keep 30 | [Limits, note 9](https://developers.cloudflare.com/workflows/reference/limits/) |

- **Default retries are risky for a paid call.** One `step.do` around an AI call can run it six times. Set `retries.limit` explicitly.
- **R2 in a step is supported.** The docs recommend storing large outputs in R2 and returning a reference. [Rules of Workflows](https://developers.cloudflare.com/workflows/build/rules-of-workflows/)
- **Status**: `instance.status()` returns `queued`, `running`, `errored`, `terminated`, `complete` and others, with `error` and `output`; `subscribe()` streams events. [Workers API](https://developers.cloudflare.com/workflows/build/workers-api/). Polling our own `cv_import` row avoids both.
- **Start latency** is not documented. **UNVERIFIED**; measure it deployed.
- **Privacy**:
  - Step returns, the final output and the payload are persisted state for the retention period.
  - Retention is set per Workflow (`default_retention`, on the Worker that defines it) or per instance (`retention.successRetention`, `retention.errorRetention`).
  - `instance.delete()` and `deleteBatch()` (up to 100) delete an instance "and its stored state". A Workflow can delete itself; execution stops there. [Delete instances](https://developers.cloudflare.com/workflows/build/trigger-workflows/)
  - Error messages are state too: do not throw errors that contain CV text.
- **EU jurisdiction**: `jurisdiction: "eu"` keeps instances running and storing data in the EU. It is fixed when the Workflow is created (a change needs a new name or deleting the Workflow), is set on the defining Worker, and is ignored in local development. [Data location](https://developers.cloudflare.com/workflows/reference/data-location/). This affects the existing ingest Workflow only if import shares it; a separate import Workflow can set it from the start.

## 3. `unpdf` on workerd

- **Version**: 3.1.0, bundling a serverless build of **pdf.js 6.5.438**. The README lists Cloudflare Workers as supported. Resolving the `workerd` condition ships JS image decoders instead of WASM. [README](https://github.com/unjs/unpdf)
- **Bundle**: about 2.1 MiB uncompressed (497 KiB gzip) in a Wrangler dry run (MEASURED). The Worker limit is 64 MiB uncompressed.
- **`numPages`** needs no page text. It reads the page tree's count, and loading also checks the first and last page (SOURCE: pdf.js `core/document.js`). MEASURED on workerd: about 45 ms for 10 pages and 65 ms for 100, HTTP round trip included. The page cap can run before extraction.
- **Cost of extraction** (MEASURED, dense text, one embedded font):

| File | workerd round trip | Node CPU | Node peak memory over base |
|---|---|---|---|
| 10 pages, 36 KB | 0.16–0.35 s | about 1.0 s cold | 16 MB |
| 100 pages, 187 KB | 2.1–2.8 s | 2.6 s | 34 MB |

  A real 5 MB designer CV with large images was not tested. Pass `maxImageSize` as the README advises, and cap `pages`.
- **Process one document once.** pdf.js takes ownership of the bytes; pass a copy or reuse one `getDocumentProxy` result (SOURCE).
- **Column order** follows the PDF's drawing order, not the layout (MEASURED):
  - drawn column by column, the text comes out column by column;
  - drawn row by row, columns merge on each line: `SKILLS Acme Example srl, Developer`.
  `extractTextItems` gives x, y and font size, so columns could be rebuilt; whether the model copes without that is an eval question.
- **Hidden text** (MEASURED):

| Text | In `extractText`? | Detectable? |
|---|---|---|
| White on white | Yes | Not from text items (no colour) |
| 0.5 pt | Yes | Yes, `fontSize` in `extractTextItems` |
| Invisible (render mode 3) | Yes | Yes, `invisibleTextLength` in `inspectPages` |
| Outside the page | No | n/a |

  OCR layers on scans also use invisible text, so do not reject files for it.
- **Links**: the text has only the label. `extractLinks` returned both the LinkedIn URL and `mailto:giulia@example.com` (MEASURED). These are contact details, so append them **before** redaction. Form field values are also missing from the text ([README](https://github.com/unjs/unpdf)).
- **Garbage text**: pdf.js falls back to an identity map when it cannot build a Unicode map (SOURCE: `core/evaluator.js`). MEASURED, as a share of non-space characters:

| File | Characters | Control, private-use, unassigned or U+FFFD |
|---|---|---|
| Normal Italian text | 46,358 | 0% |
| ToUnicode removed | 4,726 | 100% |
| ToUnicode mapped to private use | 5,384 | 100% |

  A cut-off anywhere between the two would separate these; the exact value needs real files. A map that points to the *wrong ordinary letters* passes this test, and only the model or the user would notice.
- **Scan detection**: `inspectPages` gave `textLength: 0, imageCoverage: 1` for an image-only page (MEASURED). It also decodes images, so it costs more than `extractText`.

## 4. Encrypted and malformed PDFs

unpdf rethrows pdf.js errors unchanged (SOURCE). All MEASURED on workerd:

| File | Result |
|---|---|
| Open password (RC4-128, AES-128, AES-256) | `PasswordException`, `code: 1`, "No password given" |
| Wrong password (SOURCE only) | `PasswordException`, `code: 2` |
| Owner password only (same algorithms) | **Opens and extracts normally** |
| Truncated file, header only, or a text or DOCX file renamed | `InvalidPDFException`, "Invalid PDF structure." |
| Empty file | `InvalidPDFException`, "The PDF file is empty…" |

- Match on `error.name`, not on the message.
- Owner-only files open because the standard security handler can tell that the user password is the empty string ([ISO 32000-1](https://opensource.adobe.com/dc-acrobat-sdk-docs/pdfstandards/PDF32000_2008.pdf), §7.6.3.4).
- **Anthropic** requires a "Standard PDF (no passwords/encryption)" ([PDF support](https://platform.claude.com/docs/en/build-with-claude/pdf-support)). Whether an owner-only file is rejected is **UNVERIFIED**.
- **OpenAI** documents nothing on encrypted PDFs ([File inputs](https://developers.openai.com/api/docs/guides/file-inputs)). **UNVERIFIED**.

## 5. `mammoth` on workerd

- **Works** with `{ arrayBuffer }` under Wrangler (MEASURED). About 669 KiB uncompressed.
- **Input trap**: which option works depends on the bundler.
  - The `browser` field swaps in an unzip module that accepts only `arrayBuffer`; the Node build accepts `path`, `buffer` or `file` (SOURCE).
  - Wrangler picked the browser build: `{ buffer }` failed with "Could not find file in options" (MEASURED).
  - Next's server build may pick the Node one. Pass **both** `{ arrayBuffer, buffer }`, and test the real OpenNext bundle.
- **Untrusted input**: mammoth "performs no sanitisation" and warns of possible high CPU or memory on crafted files. Links may be `javascript:`. Never render its HTML; use it only as model input. [README, Security](https://github.com/mwilliamson/mammoth.js#security)

What survives (MEASURED on a hand-written DOCX):

| Content | `extractRawText` | `convertToHtml` |
|---|---|---|
| **Header and footer** | **Lost** | **Lost** |
| Text box with a VML fallback | Kept | Kept |
| **Text box with DrawingML only** | **Lost** | **Lost** |
| Table cells | Kept, one per paragraph | Kept as a table |
| Hyperlink target | **Lost** (label kept) | Kept (`mailto:` included) |
| Soft line break | **Lost**: `Line1Line2` | Kept (`<br />`) |
| Footnote text | Lost | Kept |
| Hidden text (`w:vanish`) | Kept | Kept |
| Tracked changes | Insertions kept, deletions dropped | same |

- **Headers and footers** are not read at all: only the main document, notes, comments, styles and numbering are (SOURCE: `docx-reader.js`). The feature request is still open: [issue 9](https://github.com/mwilliamson/mammoth.js/issues/9).
- **Text boxes**: for `mc:AlternateContent` mammoth reads only the fallback branch (SOURCE). Word normally writes one, but files from other tools may not (**UNVERIFIED** per tool).
- **Images** are inlined as base64 by default; pass a converter that returns an empty `src`.
- **No warning is given** for any of these losses: `messages` was empty (MEASURED).

**Filling the gap**: unzip once with `fflate`, then:
1. read text from `word/header*.xml`, `word/footer*.xml` and any `wps:txbx` content without a fallback;
2. put it before mammoth's output.

Two ways worked in a local test: reading `<w:t>` directly, and swapping a header in as the main document so mammoth parses it (MEASURED, Node). Running mammoth in the browser would not help, because the losses are in the library.

## 6. DOCX page count

- **`docProps/app.xml` `<Pages>`** is "the total number of pages of a document **if applicable**" ([Open XML SDK](https://learn.microsoft.com/en-us/dotnet/api/documentformat.openxml.extendedproperties.pages)). It is whatever the last application wrote, and anyone can edit it.
  - LibreOffice writes it from its own page statistics ([`xmlfilterbase.cxx`](https://github.com/LibreOffice/core/blob/master/oox/source/core/xmlfilterbase.cxx)). So the ticket's assumption that LibreOffice omits it looks wrong.
  - Google Docs exports: **UNVERIFIED**.
- **`w:lastRenderedPageBreak`** marks where a page ended when last saved "by an application which paginates its content" ([Open XML SDK](https://learn.microsoft.com/en-us/dotnet/api/documentformat.openxml.wordprocessing.lastrenderedpagebreak)). Files from tools that do not paginate lack it. Explicit breaks undercount.
- **Conclusion**: no reliable count exists without layout. The cap protects cost and output size, and both follow **text length**, so cap extracted characters.
  - Suggested value: a dense 10-page fixture held about 54,000 characters with spaces. **50,000–60,000** is a defensible limit to test.
  - If `<Pages>` is present and over 10, it can reject early, but never use it to accept.

## 7. File type detection and ZIP bombs

| Type | Test |
|---|---|
| PDF | `%PDF-` within the first 1,024 bytes |
| DOCX | ZIP magic `PK\x03\x04`, then `[Content_Types].xml` with `application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml` |
| `.docm` / `.dotx` | Same, but main type `application/vnd.ms-word.document.macroEnabled.main+xml` / `…wordprocessingml.template.main+xml` |
| Legacy `.doc` or password-protected DOCX | Compound file magic `D0 CF 11 E0 A1 B1 1A E1` |

- **PDF header**: ISO 32000-1 §7.5.2 says it "shall" be the first line. pdf.js searches the first 1,024 bytes and only warns if it is missing (SOURCE); it opened a file with 2,000 junk bytes in front (MEASURED). Let the parse decide after the quick check.
- **Password-protected DOCX** is a compound file with an `EncryptedPackage` stream ([MS-OFFCRYPTO](https://learn.microsoft.com/en-us/openspecs/office_file_formats/ms-offcrypto/b60c8b35-2db2-4409-8710-59d88a793f83), [MS-CFB header](https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-cfb/05060311-bfce-4b12-874d-71fd4ce63aea)). Searching for that name in UTF-16LE tells it apart from `.doc`, so each gets its own message.
- **mammoth accepts `.docm` and `.dotx`** without complaint (MEASURED). Reject them ourselves if the policy is DOCX only.
- **`file-type` 22.4.0** runs on workerd and named DOCX, DOCM, DOTX, ZIP and CFB correctly (MEASURED). It missed a PDF with 500 leading bytes and cannot tell `.doc` from an encrypted DOCX. It adds 159 KiB. **Not worth it** for two accepted types.
- **`File.type` is not evidence.** Browsers do not read the file; the type is assumed from the extension and can be empty or changed by the OS ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/File/type)). Use it only for an early client hint.

**ZIP bombs**: 149 KB of DOCX expanded to 150 MB, and mammoth processed it without objection (MEASURED, locally, where the 128 MB limit is not enforced).

| Library | Behaviour when the declared size is honest | When it lies |
|---|---|---|
| `fflate` `unzipSync` | `filter` sees `originalSize` **before** inflating, so we can reject | Output stays at the declared size (truncated) |
| `jszip` (inside mammoth) | No limit option | Throws only **after** inflating everything |

Safe order: unzip with `fflate`, allow only the parts we need, cap each part and the total, re-zip those and give *that* to mammoth. MEASURED: mammoth reads the rebuilt file with identical output length.

## 8. Native PDF at the providers

| | Claude Haiku 5.5 | gpt-6-luna |
|---|---|---|
| Accepts PDFs | Yes ([listed](https://platform.claude.com/docs/en/build-with-claude/pdf-support)) | PDFs go to "models that accept image inputs" ([File inputs](https://developers.openai.com/api/docs/guides/file-inputs)); Luna takes images ([model page](https://developers.openai.com/api/docs/models/gpt-6-luna)) |
| Limits | 128 MB per request, 600 pages | 50 MB per file and per request |
| Text tokens per page | 1,500–3,000 | Not published |
| Image tokens per page | At most **1,568** on every model | `detail: auto` means `high`; the limit for Luna is not in the sizing table |
| Price step | Over **100K** input tokens: 5× | Over **272K** input tokens: 2× input, 1.5× output |

- **Can 10 pages pass 100K on Haiku 5.5?** Not on the documented figures: 10 × (3,000 + 1,568) = **45,680 tokens**, about $0.005. The 3,000 is "typical", not a maximum, so an extreme page could go higher, but it would need about 8,400 text tokens on every page.
- **OpenAI image cost**: the nearest documented relative, `gpt-5.6-luna`, allows 2,500 patches × 1.2 = 3,000 tokens per page at `high`. If Luna matches (**UNVERIFIED**), ten pages add up to about 30K tokens. The AI SDK's OpenAI provider (4.0.144) does not send `detail` for PDFs (SOURCE), so we cannot choose `low` through it today.
- **DOCX**: Claude document blocks do not take `.docx`. OpenAI's Responses API does, text only. The AI SDK rejects non-PDF files unless `passThroughUnsupportedFiles` is set (SOURCE). Extracting DOCX ourselves keeps both providers equal and allows redaction.
- **Error shapes**:
  - Anthropic returned HTTP 400 `invalid_request_error` with "The PDF specified was not valid." or "The PDF specified is password protected." These come from user reports in Anthropic's repository ([9714](https://github.com/anthropics/claude-code/issues/9714), [19013](https://github.com/anthropics/claude-code/issues/19013)), not from the API docs.
  - OpenAI: not documented. **UNVERIFIED**.
  - Neither should be retried. Whether a rejected request is billed was not found.

## 9. Latency and timeouts

- **Haiku 5.5**: Anthropic's cookbook reports **581 output tokens per second** at medium effort in its own test ([Latency optimization](https://platform.claude.com/cookbook/latency-optimization-latency-optimization)). It is one measurement, not a guarantee. The same page notes that Haiku writes more tokens per task.
  - Estimate: 3,000–6,000 output tokens ≈ **5–10 s**, plus time to first token.
  - Adaptive thinking is on by default at `medium` effort and counts toward `max_tokens` ([What's new](https://platform.claude.com/docs/en/models/haiku-5-5/whats-new-haiku-5-5)). Set a low effort for extraction, and leave headroom.
- **gpt-6-luna**: no published speed. OpenAI's [Fast mode page](https://openai.com/api-fast-mode/) promises over 100 tokens per second only for the older GPT-5.6 Luna, at the Fast price. At 100 tokens per second, 3,000–6,000 tokens would take 30–60 s. Default reasoning effort is `medium`.
- **AI SDK**: `timeout` is optional, with no default documented; `maxRetries` defaults to **2** and applies per call. `timeout.totalMs` covers retries. [Settings](https://ai-sdk.dev/docs/ai-sdk-core/settings)
- **AI Gateway**: `cf-aig-request-timeout` measures time to the **first part** of the response, so on a non-streamed call it effectively covers the whole generation. No default is documented (**UNVERIFIED**). Gateway retries go up to 5 attempts. [Request handling](https://developers.cloudflare.com/ai-gateway/configuration/request-handling/). `ai-gateway-provider` 4.0.2 exposes it as `requestTimeoutMs` (SOURCE).
- **Retries multiply**: Workflow step × AI SDK × Gateway. Only one layer should retry.

## Corrections to earlier research

- **Research 04 §7, mammoth**: "expected to work" is now MEASURED on plain workerd. But its suggestion to use `extractRawText`, or the browser as a fallback, does not address the lost headers, text boxes, links and line breaks.
- **Research 04 §7, "fewer than about 200 characters"**: not sufficient alone; broken fonts yield long garbage.
- **Research 04 §4 cost note** ("plus image tokens"): the image part is now documented as at most 1,568 tokens per page.
- **Research 28 §5**: no contradiction. It adds that the AI Gateway body limit is unverified; this research found no published value either.

## Checks that need a deployed Worker

Phase 0 (research 28 already owns the 5 MB inline PDF through AI Gateway; do not duplicate it):
- unpdf and mammoth **inside the real OpenNext bundle**: both load, and mammoth accepts the input we pass.
- A 5 MB multipart upload through the OpenNext route handler, with Next's proxy active, arrives whole.
- The Server Action limit on OpenNext, only if an action is used for the upload.

P4b:
- CPU time and memory for a real image-heavy 5 MB, 10-page PDF, and for two at once in one isolate.
- Workflow start delay from the web Worker's cross-script binding, if import runs in a Workflow.
- Closing the tab during a synchronous import: what completes within 30 seconds.
- `instance.delete()` removes the state, and an EU Workflow is created with `jurisdiction: "eu"`.
- Both providers with an open-password, an owner-only and a truncated PDF: error shape and billing.
- Tokens and latency per page for both models on the fixtures.
- Real exports from Word, Google Docs, LibreOffice, Canva and Europass: headers, text boxes, `<Pages>`, column order, and the garbage threshold.

## Open questions / unverified

- Whether OpenNext applies `proxyClientMaxBodySize`.
- AI Gateway's maximum body size and default timeout.
- Whether Google Docs exports `<Pages>`, and which tools write text boxes without a fallback.
- `gpt-6-luna` image tokens per page and output speed.
- Provider handling of owner-only encrypted PDFs, and billing of rejected files.
- The word "typically" in Anthropic's 1,500–3,000 text tokens per page: no maximum is given.

## Sources (read 2026-12-24)

- Cloudflare: [Workers limits](https://developers.cloudflare.com/workers/platform/limits/), [Context](https://developers.cloudflare.com/workers/runtime-apis/context/), [Compatibility flags](https://developers.cloudflare.com/workers/configuration/compatibility-flags/), [Workflows limits](https://developers.cloudflare.com/workflows/reference/limits/), [Sleeping and retrying](https://developers.cloudflare.com/workflows/build/sleeping-and-retrying/), [Workers API](https://developers.cloudflare.com/workflows/build/workers-api/), [Trigger Workflows](https://developers.cloudflare.com/workflows/build/trigger-workflows/), [Rules of Workflows](https://developers.cloudflare.com/workflows/build/rules-of-workflows/), [Data location](https://developers.cloudflare.com/workflows/reference/data-location/), [AI Gateway request handling](https://developers.cloudflare.com/ai-gateway/configuration/request-handling/), [AI Gateway limits](https://developers.cloudflare.com/ai-gateway/reference/limits/)
- Next.js: [serverActions](https://nextjs.org/docs/app/api-reference/config/next-config-js/serverActions), [proxyClientMaxBodySize](https://nextjs.org/docs/app/api-reference/config/next-config-js/proxyClientMaxBodySize)
- Anthropic: [PDF support](https://platform.claude.com/docs/en/build-with-claude/pdf-support), [Vision](https://platform.claude.com/docs/en/build-with-claude/vision), [Pricing](https://platform.claude.com/docs/en/about-claude/pricing), [Haiku 5.5](https://platform.claude.com/docs/en/models/haiku-5-5/overview), [What's new in Haiku 5.5](https://platform.claude.com/docs/en/models/haiku-5-5/whats-new-haiku-5-5), [Latency cookbook](https://platform.claude.com/cookbook/latency-optimization-latency-optimization)
- OpenAI: [File inputs](https://developers.openai.com/api/docs/guides/file-inputs), [Images and vision](https://developers.openai.com/api/docs/guides/images-vision), [GPT-6 Luna](https://developers.openai.com/api/docs/models/gpt-6-luna), [Fast mode](https://openai.com/api-fast-mode/)
- AI SDK: [Settings](https://ai-sdk.dev/docs/ai-sdk-core/settings)
- Formats: [ISO 32000-1](https://opensource.adobe.com/dc-acrobat-sdk-docs/pdfstandards/PDF32000_2008.pdf), [Open XML `Pages`](https://learn.microsoft.com/en-us/dotnet/api/documentformat.openxml.extendedproperties.pages), [`LastRenderedPageBreak`](https://learn.microsoft.com/en-us/dotnet/api/documentformat.openxml.wordprocessing.lastrenderedpagebreak), [MS-OFFCRYPTO](https://learn.microsoft.com/en-us/openspecs/office_file_formats/ms-offcrypto/b60c8b35-2db2-4409-8710-59d88a793f83), [MS-CFB](https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-cfb/05060311-bfce-4b12-874d-71fd4ce63aea), [MDN `File.type`](https://developer.mozilla.org/en-US/docs/Web/API/File/type)
- Source read: [pdf.js v6.5.438](https://github.com/mozilla/pdf.js/tree/v6.5.438/src), [unpdf](https://github.com/unjs/unpdf), [mammoth.js](https://github.com/mwilliamson/mammoth.js), [LibreOffice `xmlfilterbase.cxx`](https://github.com/LibreOffice/core/blob/master/oox/source/core/xmlfilterbase.cxx); npm packages `next` 16.5.3, `@opennextjs/cloudflare` 1.21.2, `fflate` 0.8.4, `jszip` 3.10.2, `file-type` 22.4.0, `@ai-sdk/openai` 4.0.144, `ai-gateway-provider` 4.0.2
