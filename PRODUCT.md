# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Next.js (OpenNext) on Cloudflare Workers, TypeScript strict, D1 + Drizzle, Better Auth, next-intl (EN/IT). Decided in ADRs 0001–0018 under `adr/`. The component library and styling system are decided in "Decide the visual design system" (issue 15).

## Users

- **The owner (primary):** a full-stack developer looking for a job in Italy or remotely. They use the dashboard every day to find matching jobs, compare them against their CV and plan which ones to apply to next. Design trade-offs favour this daily use.
- **Recruiters and interviewers (secondary):** they see the app screen-shared during job interviews (often over compressed video on a laptop), or log into their own sandbox account and explore it alone. To them the app is evidence of the owner's full-stack and AI-assisted development skill.

## Product Purpose

An invite-only, bilingual (EN/IT) job dashboard. It pulls jobs daily from official, free job APIs and feeds; searches them by title, company or skill, with Remote and Italy filters; scores each job against the active CV; and keeps an ordered "apply next" list. Later phases add market insights, a CV builder, an application tracker and AI features. Success means the owner actually uses it to run their job hunt, and recruiters come away convinced by the craft.

## Positioning

A real, working tool, used daily by the person who built it, that doubles as a portfolio piece. Every job's skills are matched against the user's own CV (✓ on the CV, missing required, missing preferred), so the "why apply here" is visible at a glance. Data comes only from official sources, with no scraping.

## Operating Context

- Desktop, daily: sessions of a few minutes to an hour, often in the evening.
- Screen-shared in interviews: compressed video, a small laptop screen at the other end.
- Phone: quick checks of new matches and the apply-next list.
- Recruiter self-serve: a sandbox account with seeded demo data, explored alone.

## Capabilities and Constraints

- P1: daily job sync, full-text search, Remote/Italy toggles (AND; both off = Global), a sortable job table with a detail panel, match % and skill chips against the active CV, a short CV form (name, language, target role, skills with years) for the owner, members and guests, and the "apply next" list (manual order plus a one-shot "Re-sort by match").
- Layout fixed by "Prototype the dashboard and job search UX" (Variant C): a sidebar (Search, Apply next, Applications, Market insights, CVs; active CV and Account in the footer; EN/IT moved to Account on 2026-12-29), a search page with a table and a detail panel, and an "apply next" page.
- Every string comes in EN and IT. Italian strings run longer.
- Hosting budget about $0–5/month, so no paid font or UI-kit licences are assumed.
- The app's name and domain are undecided. It shows the working name "Jobdash" until the owner chooses, before the first real invite.

## Brand Commitments

None yet; the name is a placeholder. The owner rules out: a generic SaaS-template look, flashiness (gradients, glows, gratuitous motion), a cold spreadsheet feel, and playfulness (cute illustrations, emoji, gamification).

## Evidence on Hand

- The Variant C prototype with mock data: `prototypes/10-dashboard-search-ux/PROTOTYPE-index.html`.
- There are no real users, testimonials or metrics. Do not invent any. Demo data must be labelled as such.

## Product Principles

1. A tool first, a showcase second: the craft shows through precision, not decoration.
2. The match is the point: every surface should answer "how well do I fit this, and what am I missing?" fastest.
3. Legible under bad conditions: it has to read over compressed screen-share and on a phone.
4. Bilingual as a first-class concern, not a translation afterthought.

## Accessibility & Inclusion

WCAG 2.2 AA: text contrast, full keyboard navigation of the job table and detail panel, visible focus, and match states that never rely on colour alone (the chips currently rely on green and red).
