# Contributing

Work is planned as [GitHub issues](https://github.com/AdrianPaval/jobdash/issues), one pull request each, in milestone order.

## Definition of done

Applies to every ticket.

- [ ] Every "Checks to run first" item is answered before the feature is built, and its ADR records the result. A failed check uses the written fallback. With no fallback, stop and ask the owner.
- [ ] The seams under test are confirmed first. In `core`, the adapters and `defineAction`, the test is written before the code.
- [ ] All required CI checks pass ([ADR 0024](docs/adr/0024-testing-strategy.md)).
- [ ] Journeys run in English and Italian, and axe finds nothing in light or dark.
- [ ] Every string exists in both languages.
- [ ] Every new facade method has an isolation case, and every new user-owned table is in the export and in `purgeUser`.
- [ ] No raw SQL names another module's table: lint checks table ownership through imports only ([ADR 0026](docs/adr/0026-cv-content-schema-cloning-and-active-cv.md)).
- [ ] Migrations only expand ([ADR 0012](docs/adr/0012-expand-contract-migrations.md)).
- [ ] The screen follows [DESIGN.md](DESIGN.md) at its five breakpoints. A deliberate difference is written back into DESIGN.md.
- [ ] A changed decision is written into its ADR in the same pull request.
- [ ] The demo in the ticket works on the preview URL, and after the merge in production.

## What never enters the repo

The repo is public. These rules cover fixtures, tests, screenshots, issues, pull requests, CI logs and the preview environment:

- **The owner's real CV,** or any part of it. It lives only in the owner's production account.
- **Text from real job postings.** Fixtures keep the structure or the skill wording of a real one; everything else is fictional.
- **Data about real users, secrets, and local paths.**
