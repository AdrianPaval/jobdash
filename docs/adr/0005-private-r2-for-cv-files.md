# 0005. Private EU R2 bucket for uploaded CVs; PDFs exported client-side

- Status: Accepted
- Date: 2026-12-23

## Context

Users can import an existing CV (PDF/DOCX) and export CVs as PDF. R2 has a 10 GB free tier and no egress fees. PDF generation with `@react-pdf/renderer` is fragile on Workers (WASM and font loading) but works well in the browser. Sources: [research 01 §5](../planning/research/01-cloudflare-nextjs-platform.md), [research 04 §7–8](../planning/research/04-ai-and-documents-on-workers.md).

## Decision

- Uploaded CV originals go to a **private R2 bucket** created in the **EU jurisdiction**, one bucket per environment.
- Files are served only through a **session-checked route**: no public bucket, no presigned URLs for now.
- **Exported PDFs are generated in the browser** and are not stored server-side unless the user explicitly saves one.

## Alternatives considered

- **Presigned URLs.** Deferred: unnecessary at this scale, and the specifics were unverified.
- **Server-side PDF rendering** (Browser Run). Kept as a fallback only.

## Consequences

- Account deletion must also delete the user's R2 objects.
