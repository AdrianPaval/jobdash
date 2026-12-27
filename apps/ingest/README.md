# @jobdash/ingest

The Worker that will sync job postings. It has no public address: `web` starts its Workflow through a cross-script binding. For now a normal run has one empty step.

`src/ai-check/` makes a few real AI calls on fictional postings, on preview only: `pnpm check:ai`, or the "AI check" workflow on GitHub. Preview holds its secrets: `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `AI_GATEWAY_URL` and `AI_GATEWAY_TOKEN`.
