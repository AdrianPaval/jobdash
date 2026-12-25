# 0008. next-intl with a locale cookie, no locale URLs

- Status: Accepted
- Date: 2026-12-23

## Context

The UI is in English and Italian. next-intl's i18n routing (`/en/…`, `/it/…`) needs a proxy for locale negotiation, which [0002](0002-opennext-adapter-no-proxy-no-isr.md) rules out. The app is invite-only, so per-locale URLs bring no SEO benefit. Source: [research 01 §9](../planning/research/01-cloudflare-nextjs-platform.md).

## Decision

- **next-intl without i18n routing.** The locale is read from a cookie in `i18n/request.ts`.
- First visit defaults from `Accept-Language`; the user switches in the UI, which sets the cookie.
- No locale prefixes anywhere, including public pages (landing, privacy).

## Alternatives considered

- **i18n routing with a proxy.** Rejected: needs the experimental Node proxy.

## Consequences

- Links can't force a language; a shared URL renders in the viewer's language.
