# 0015. Static security headers and CSP via next.config

- Status: Accepted
- Date: 2026-12-23

## Context

Nonce-based CSP in Next.js needs a proxy, which [0002](0002-opennext-adapter-no-proxy-no-isr.md) rules out. Next.js emits inline bootstrap scripts, which a strict CSP without nonces blocks.

## Decision

Set static headers through `next.config` `headers()`:

- CSP with `default-src 'self'`, `script-src 'self' 'unsafe-inline'`, `frame-ancestors 'none'`, and an explicit allowlist for anything else the app loads.
- HSTS, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`.

## Alternatives considered

- **Nonce-based CSP.** Rejected: needs a proxy.
- **Next's experimental SRI/hash-based CSP.** Rejected: less proven on OpenNext.

## Consequences

- **Zod in the browser tries `eval` when it loads,** which this CSP blocks and reports. It works without it, but the report fails every journey. Until a form needs Zod in the browser, schemas stay on the server; the first one that does must set `z.config({ jitless: true })` before any schema is built (2026-12-27).
- `next/font` downloads the fonts during the build and serves them from our own address, so the CSP needs no entry for them. The 2FA QR code is an inline SVG drawn in the browser: no image request, and the secret stays on the page (2026-12-27).
- Static files are served without running the Worker, so `next.config` headers don't reach them. `apps/web/public/_headers` gives them `nosniff` and `noindex` (2026-12-25).
- `'unsafe-inline'` for scripts is an openly stated trade-off. The upgrade path is nonces if a proxy is ever adopted.
