# 0008. next-intl with a locale cookie, no locale URLs

- Status: Accepted
- Date: 2026-12-23

## Context

The UI is in English and Italian. next-intl's i18n routing (`/en/…`, `/it/…`) needs a proxy for locale negotiation, which [0002](0002-opennext-adapter-no-proxy-no-isr.md) rules out. The app is invite-only, so per-locale URLs bring no SEO benefit. Source: [research 01 §9](../planning/research/01-cloudflare-nextjs-platform.md).

## Decision

- **next-intl without i18n routing.** The locale is read from a cookie in `i18n/request.ts`.
- First visit defaults from `Accept-Language`; the user switches in the UI, which sets the cookie.
- The switch posts to `/api/display`, a route handler that sets the `locale` cookie for a year, and then refreshes the page's data, so nothing typed is lost (2026-12-27).
  - Not a Server Function: those all need a signed-in user (0022), and the sign-in page has the switch too.
  - Not a cookie set by a script: Safari deletes those after 7 days.
- The theme (System, Light, Dark) works the same way, in the `theme` cookie. It is kept per browser, not per user: it works signed out, and needs no column in `user_pref` (2026-12-27).
- The browser gets only the message groups its components use. Everything sent to it can be read by any visitor, signed out too (2026-12-27).
- No locale prefixes anywhere, including public pages (landing, privacy).

## Alternatives considered

- **i18n routing with a proxy.** Rejected: needs the experimental Node proxy.

## Consequences

- Links can't force a language; a shared URL renders in the viewer's language.
- **Dates are right in the deployed Worker** (checked 2026-12-27 on the preview ingest Worker). `Intl` with `timeZone: 'Europe/Rome'` has the Italian names and both clock changes: 23:30 UTC on 23 December reads "24 dic 2026" and "24 Dec 2026". `it-IT` numbers read "12.345,6" and "45.000 €". English writes September as "5 Sept 2026"; accept it, don't force it.
