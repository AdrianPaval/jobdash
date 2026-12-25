Type: grilling
Status: resolved
Assignee: owner (wayfinder session 2026-12-25)
Blocked by: 33, 34
Map: ../map.md

# Decide the final phased ticket breakdown

## Question

In which order do we build the spec, and what are the implementation tickets for each phase? This is the last step before handoff.

**To decide:**
- **Phase 0, the walking skeleton:** which of the map's [Phase 0 checks](../map.md#phase-0-checks) really must pass before P1, and which can wait for the phase that needs them. Several concern only P3 or P4, and running all of them first would delay P1 for little.
- **The slices of P1 to P4:** vertical and demoable, each naming the ADRs it implements, its acceptance checks and its blockers. P4a, P4b and P4c are already sliced in [ADR 0027](../../adr/0027-ai-feature-catalogue-and-guardrails.md); the tracker's split is in [ADR 0029](../../adr/0029-application-tracker.md).
- **The CV page's market-fit card:** in P2 with its data, or in P3 with the editor. P1 already ships the CV form ([Decide how a CV gets into P1](34-p1-cv.md)).
- **Ticket format and home:** GitHub issues or files in the new repo, and how these planning files move there (ADRs to `docs/adr/`, the glossary to the root).
- **Build-time content tasks:** the skill and role seed lists, the persona fixture, the ATS company list, the eval sets, the privacy page's wording.
- **The app's name and domain:** "jobdash" is still a placeholder.
- **The remaining later ideas on the map:** saved searches with a daily digest, skill co-occurrence and related-skill credit. Build them, or rule them out of scope for v1, so that nothing is left in "Not yet specified".

**Doesn't block this:** the three permission requests ([Adzuna](13-adzuna-permission.md), [4dayweek](16-4dayweek-permission.md), [Himalayas](25-himalayas-closed-postings-permission.md)). Each gates only its own adapter or retention setting.

Use the `grilling` skill. The breakdown may need more than one session: settle the phases and the ticket format first, then write the tickets phase by phase.

## Answer

Resolved 2026-12-25 by grilling with the owner, who accepted every recommendation (11 questions, asked one at a time). The tickets are in [build/](https://github.com/AdrianPaval/jobdash/milestones): 38 in order, plus 2 that wait for a permission.

- **Phase 0 checks:** a check blocks P1 only if P1 uses the thing and a failure would change the stack, the schema or a pattern every slice copies. Every other check is the first thing done in the ticket that needs it. A small script records RemoteOK's and Himalayas' feeds from day one, because those two answers need days.
- **Slices:** Phase 0 has 4, P1 13, P2 6, P3 7 and P4 8 (P4a 3, P4b 2, P4c 3). The owner can use the app daily after 1.8. No real invite goes out before 1.12.
- **Market-fit card:** P2, on the P1 CV page, with the fit line and the demand figures. It moves to the plane in P3.
- **Adzuna and 4dayweek:** built only once permission is recorded, outside the phases. Changes ADR 0019.
- **CV import:** owner-only until ADR 0028's accuracy targets are met in 4.5.
- **Ticket format and home:** GitHub issues, drafted as files here and published once by ticket 0.1. One milestone per phase, native blockers.
- **Planning files:** copied into the new repo's first commit, `adr/` to `docs/adr/`, the glossary, PRODUCT.md and DESIGN.md to the root, the rest to `docs/planning/`. Steps in [build/README.md](https://github.com/AdrianPaval/jobdash/issues/1).
- **Content tasks:** made in the slice that first needs them. The owner checks every label of the skill eval set.
- **Real posting text never enters the public repo:** fixtures and the eval set are rewritten. Changes ADRs 0016, 0017 and 0024.
- **Name and domain:** still open. The owner first accepted a suggested name, then took it back the same day. It doesn't block building, so it moved to [Choose the app's name and domain](36-name-and-domain.md) and must be settled by 1.12.
- **Later ideas:** saved searches with a digest, skill co-occurrence and related-skill credit are out of scope for v1.

**Settled while writing up, not asked:**
- The two permission-gated tickets are blocked by 1.13, not 1.4 as first said, because the permission gate and "Purge source" arrive there and both licences can be withdrawn.
- If Remotive's feed is too small to show anything, 1.2 starts with Jobicy instead.
- OpenAI gets no user data before its data processing form is executed (4.2). Until then production uses Claude only.

**Amended:** ADRs 0010, 0016, 0017, 0019, 0022, 0024, 0025, 0026 and 0028, the ADR README, PRODUCT.md and DESIGN.md.
