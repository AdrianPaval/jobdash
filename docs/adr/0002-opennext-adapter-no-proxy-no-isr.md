# 0002. OpenNext on Next.js 16, with no proxy and no ISR

- Status: Accepted
- Date: 2026-12-23

## Context

Two adapters run Next.js on Workers. **OpenNext** (`@opennextjs/cloudflare`) builds the real `next build` output and supports all Next.js 16 minors. **vinext** is Cloudflare's Vite reimplementation of the Next.js API, now its default for new apps, but it reached 1.0 in Sep 2026, its README says "use with caution", and its i18n support is partial. In Next.js 16, `proxy.ts` (formerly middleware) always runs on Node.js, which OpenNext supports only experimentally. ISR on OpenNext needs Durable Objects, and a Worker with Durable Objects loses preview (Version) URLs. Source: [research 01 §1, §9](../planning/research/01-cloudflare-nextjs-platform.md).

## Decision

- Use **OpenNext on Next.js 16**, versions pinned.
- **No `proxy.ts`/middleware.** Auth is checked in layouts and Server Functions; locale comes from a cookie ([0008](0008-cookie-based-next-intl.md)).
- **No ISR.** The dashboard is per-user and dynamic.
- Create DB and auth clients per request (avoids "Cannot perform I/O on behalf of a different request").
- Build on Linux (GitHub Actions or WSL); OpenNext doesn't guarantee Windows builds.

## Alternatives considered

- **vinext.** Rejected for now: too new for a recruiter-facing app, and next-intl compatibility is undocumented. Reconsider when vinext drops its caution label; migration is a documented path.
- **Experimental Node proxy on OpenNext.** Rejected: not production-ready.

## Consequences

- Features that would normally live in a proxy (locale negotiation, auth redirects, CSP nonces) are handled elsewhere; see [0008](0008-cookie-based-next-intl.md) and [0015](0015-static-security-headers.md).
- No Durable Objects in the `web` Worker, so preview URLs keep working.
