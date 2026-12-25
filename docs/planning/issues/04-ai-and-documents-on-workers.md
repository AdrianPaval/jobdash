Type: research
Status: resolved
Blocked by:
Map: ../map.md

# Research: Multi-provider AI and document handling on Workers

## Question

How should OpenAI and Claude be used behind one abstraction on Cloudflare Workers? Cover: provider-abstraction libraries (e.g. Vercel AI SDK) and their Workers compatibility, structured/JSON output support per provider, streaming, current recommended models and pricing for both providers, spend-cap/usage-limit mechanisms, Cloudflare AI Gateway (caching, rate limits, logging). Also: parsing uploaded PDF/DOCX CVs on Workers, and generating PDF CVs (on Workers vs client-side), with EN/IT text.

Findings: [research/04-ai-and-documents-on-workers.md](../research/04-ai-and-documents-on-workers.md)

## Answer

- Use the Vercel AI SDK (`ai` v7 + `@ai-sdk/openai` + `@ai-sdk/anthropic`). It provides one `generateText`/`streamText` API, with `Output.object` for schema JSON. Pick the provider and model at runtime from a D1 setting. Route both through Cloudflare AI Gateway (`ai-gateway-provider`) for logging, caching and fallback.
- Default models: `claude-sonnet-5-6` or `gpt-6.2-sol` (both $2/$10 per MTok). Cheap tier: `claude-haiku-5-5` or `gpt-6-luna` ($0.10/$0.50). Claude models after 5.5 no longer guarantee schema JSON, so pin 5.5 for parsing or validate and retry. OpenAI strict mode requires nullable fields instead of optional ones.
- Spend cap in 3 layers: AI Gateway Policies (UTC budgets, 429), provider hard caps (OpenAI project hard limit, Claude workspace limit), and an app-side D1 ledger. The ledger is the only check that blocks before money is spent.
- CV import: PDFs go to the model as native file parts (both providers read text plus page images). Alternatively, extract PDF text with `unpdf` (works on Workers) and DOCX text with `mammoth` (`{arrayBuffer}`), then send the text.
- PDF export: generate client-side with `@react-pdf/renderer` and an embedded TTF (it is fragile on Workers because of WASM). Server-side fallback: Cloudflare Browser Run PDF. Italian accents are fine.
- Findings: [research/04-ai-and-documents-on-workers.md](../research/04-ai-and-documents-on-workers.md)
