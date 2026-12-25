Type: prototype
Status: resolved
Assignee: claude (session 2026-12-23)
Blocked by: 09
Map: ../map.md

# Prototype the dashboard and job search UX

## Question

How should the main dashboard look and behave: job title search, Remote / Italy / Global filters, results list, highlighting of skills that match the active CV, the ordered "apply next" to-do list, and EN/IT switch?

Prototype (throwaway, primary source): [prototypes/10-dashboard-search-ux/PROTOTYPE-index.html](../prototypes/10-dashboard-search-ux/PROTOTYPE-index.html), with three variants (`?variant=A|B|C`). It isn't on a git branch because the folder isn't a repo yet. Move it to a `prototype/dashboard-search-ux` branch once the repo exists, never to main.

## Answer

Resolved 2026-12-23. The owner reviewed three variants and picked **Variant C, the full app layout**. They noted that its visual design can be improved; that work is now [Decide the visual design system](15-visual-design-system.md). Variant A (search-first, three columns) and Variant B (today/triage feed with a search pop-up) were rejected as the base.

Decided (structure and behaviour, not visuals):

- **App layout:** a left sidebar with Search, Apply next (with a count), Applications, Market insights and CVs. The last three are later-phase pages. The **active CV** selector and the **EN/IT** switch sit in the sidebar footer.
- **Search page:** a text query box over FTS (title, company, skill) plus a **table** of jobs:
  - columns: title (with skill chips and a "new" badge), company, where (location + work mode), salary (annual EUR, compact; "n/a" when unknown), match %, posted;
  - every column header sorts; the default is best match.
- **Location filters:** two **independent toggles**, Remote and Italy, which combine with AND. Remote filters on `is_remote`, Italy on `italy_eligible`; both on means remote jobs open to Italy, and both off means Global (no location filter). This is not one exclusive choice.
- **Detail panel:** selecting a row opens a panel on the right with:
  - title, company, location, salary, posted date and source;
  - the match % against the active CV;
  - a **Save → Apply next** button and a link to the original posting;
  - required and preferred skills, each ✓ (on the CV) or ✗.
- **Match highlighting:** chips are green ✓ when the skill is on the active CV, red when it's a missing required skill, and grey when it's a missing preferred/unspecified skill. Changing the active CV re-scores and re-highlights everything. (The prototype's 2/1 weighting is a placeholder; [Decide relevancy and market-fit scoring](14-relevancy-and-market-fit-scoring.md) decides the real formula.)
- **Apply next:** its own page, a numbered list of saved jobs:
  - each row shows the match % and the reason ("matches X of Y required skills");
  - the user reorders with ▲▼, and that writes `application.sort_order`;
  - a **"Re-sort by match"** button rewrites the whole order once by score;
  - newly saved jobs go to the end;
  - the order is not automatic and there is no pinning.

Knock-on effects:
- **Persisting the active CV:** the "active CV" must be stored per user, e.g. `user.active_cv_id` or a user setting. Settle this in the CV builder design.
- **Apply next ordering:** the ordering half of the tracker fog is now decided (manual order plus a one-shot re-sort). Only the final states and notes remain.
- **Scoring:** "Re-sort by match" and the match column need a job×CV score that can be computed or cached for the visible page and the saved list. This feeds [Decide relevancy and market-fit scoring](14-relevancy-and-market-fit-scoring.md).
