Type: prototype
Status: resolved
Assignee: claude (session 2026-12-23, market insights page prototype)
Blocked by: 23
Map: ../map.md

# Prototype the market insights page

## Question

Given the catalogue from [Decide the market insights catalogue and aggregation](23-market-insights-catalogue.md), how should the Market insights page look and behave?

The answer should cover:
- **Layout:** what sits above the fold, the role and scope pickers (reusing Search's Remote/Italy toggles?), the time range, and how many charts versus tables, inside Variant C's shell (sidebar, dense sheets).
- **Chart forms per metric:** trend lines, ranked bars, a salary range display, and the small-sample treatment (suppressed, greyed, "n = 12"). Follow DESIGN.md's "Raccomandata" world and the `dataviz` skill: no colour-only encoding, tabular numerals, light and dark.
- **Market-fit:** if ADR 0020's market-fit is shown here, how the active CV's coverage and gap list appear next to market demand.
- **States:** cold start (little or no history), a source outage ("data may be stale"), an empty role pool.
- **Accessibility and i18n:** a data-table alternative for every chart, keyboard access, EN/IT number and date formats, five breakpoints including phone.
- **Charting library:** confirm research 22's recommendation in a real prototype.

Use the `impeccable` and `dataviz` skills; follow DESIGN.md and PRODUCT.md. Output: the prototype linked from this ticket, plus DESIGN.md updates for any new components (chart tokens, the small-sample marker).

### Raised by research 22
- **Chart library lean:** server-rendered SVG (visx 4.0, ~24 KB, or hand-rolled d3-scale/shape, ~15 KB) over Recharts (135 KB, client-only render) or Observable Plot (needs a DOM); Nivo is stale.
- **DESIGN.md has no chart palette:** Postal Ink Blue fails the `dataviz` validator, and yellow, vermilion and green are reserved. Define and validate a light + dark chart palette here before any multi-series chart.
- Workers' `Intl` runs in UTC: format dates with `timeZone: 'Europe/Rome'`.

### Settled by ADR 0025 (take as given)
[Decide the market insights catalogue and aggregation](23-market-insights-catalogue.md) fixed what the page shows ([ADR 0025](../../adr/0025-market-insights-catalogue-and-aggregation.md)):
- **Role-first:**
  - a role picker (default: the active CV's target role; "All tech roles" = role 0) and a scope picker (default: the Search Remote/Italy toggles);
  - seniority is a breakdown only.
- **Panels to design:**
  - pool size;
  - top skills (top 50 stored, required share beside each, ✓/✗ against the active CV plus a market-fit headline when the role is the CV's target);
  - new jobs and open jobs over time (weekly buckets);
  - top roles by demand (role 0 view);
  - remote share and Italy vs Global;
  - skill trend with "Δ vs 90 days ago";
  - salary p25/p50/p75 per **salary market** (Based in Italy / Remote, open to Italy; never one "Italy" band), with "salaries quoted: n";
  - share of jobs stating a salary;
  - seniority mix;
  - days until the employer closed it;
  - the source-mix footnote linking to the Data sources page.
- **Small samples:** the reader returns `{ status: 'insufficient', n }` below the thresholds (pool 30, salaries 30, closes 30, required share 10). Show "n = 12, too few to show", never the value. Trend points below a threshold are gaps.
- **States:**
  - cold start: a snapshot from day one labelled "since <launch date>", trends hidden until 30 days of history, Δ until 90;
  - outage days are marked from `market_day.degraded_sources`;
  - "as of" is the latest completed `market_day`;
  - after a metric version bump, the trend marks the break;
  - Italy-based figures carry a "curated company list" caveat.
- **Copy:** EN/IT labels per metric are in ADR 0025. Every panel shows a definition, its window, its n and the source line. The About page gets "How insights are computed".
- **Data for the prototype:** `buildFixtureCatalog` plus a one-year `aggregate(day)` backfill gives realistic history, or mock the same shapes.


## Answer

Resolved 2026-12-23, with the owner choosing each open point on the prototype.

**Prototype:** [prototypes/24-market-insights-page/PROTOTYPE-index.html](../prototypes/24-market-insights-page/PROTOTYPE-index.html). It opens from disk.
- **Switches:**
  - `?variant=A|B|C`;
  - `?state=normal|warm|cold`;
  - `?theme=dark`, `?lang=it`, `?role=0..9`, `?expand=<skill id>`.
- **Files:** demo data and the mock reader are in `insights-mock.mjs` (rows shaped like `market_stat` / `market_day`, with thresholds applied as `core/insights` will apply them), and the charts are in `charts.mjs`.
- **Rebuild:** `npm install && node build.mjs`.
- **Server-render proof:** `node ssr-check.mjs`.

**Decided:**
- **Layout A · Brief**, over B (stat-tile board) and C (skill ledger with Search's detail plane). It is one reading column inside Variant C's shell:
  - the toolbar (role, Remote/Italy toggles, trends span);
  - a headline sentence ("255 full-stack developer jobs in the last 90 days: remote and open to Italy. Your CV covers 71% of what they ask for.");
  - the market-fit card (figure, "covers 14 of the top 30 skills", gap chips, a link to the CV), shown only for the CV's target role;
  - the skill bar table at full width;
  - two-up panels: New jobs | Remote and Italy share, then Salary | Seniority mix over Days until the employer closed it;
  - the source-mix and attribution footer.
- **Pickers:**
  - **Role:** a Select, defaulting to the active CV's target role and suffixed "· your CV's target". Role 0 adds Top roles by demand, whose names switch the role.
  - **Scope:** **Search's Remote and Italy toggles, as one per-user setting shared with Search.** All four toggle states are real scopes, so ADR 0025 gains the count scope `remote_italy_ok` (both on).
- **Time range:**
  - snapshot panels stay "last 90 days", or "since <launch>" while history is shorter;
  - a **Trends** control (6 mo / 1 yr / All, default 1 yr) scopes only the trend charts, and is hidden during cold start.
- **Chart form per metric:**
  - **Skills:** a semantic bar table: rank, ✓/✗ chip (gap = missing within the top 30, dashed = 31–50, a "Market fit counts the skills above this line" divider), an "asked in" bar split into required and not required, required %, and Δ 90 d. Rows stay ranked by weighted demand (market-fit's order), and the definition line says so.
  - **Skill trend:** **an inline expanded row** (one at a time, `aria-expanded`), holding the trend line, Δ, required share with n, Chart/Table, and "See jobs asking for X".
  - **New jobs:** weekly columns.
  - **Remote and Italy share:** two large figures over a two-line share chart with end labels.
  - **Salary:** one p25–p75 band per salary market, with a median tick, p25/p75 at the ends, the row name with "salaries quoted: n", "Jobs stating a salary: 36%" and the curated-list caveat. It always shows both markets, whatever the toggles.
  - **Seniority:** a tall segmented bar in ordinal ink steps, with "Not stated" dashed.
  - **Days to close:** a single figure with the employer-close n.
  - **Source mix:** a footer line linking to Data sources.
- **Small-sample mark:** **a dashed empty slot plus "n = 18, too few to show"**, in three sizes. In charts, thin points are gaps (never interpolated) with a dotted baseline segment.
- **States:**
  - **Cold start:** snapshots from day one labelled "Since <date>", and trend bodies replaced by "Trends start on <launch + 30 days>".
  - **Warming up:** the Δ header reads "Δ from <launch + 90 days>".
  - **Outage weeks:** a whole-week wash plus a note naming the source.
  - **Version break:** a dashed reference line, **only on charts of the metric that changed**.
  - **Empty pool:** one empty sheet with buttons that widen the scope, with salary still shown.
  - **Caveat:** the Italy-based "curated company list" caveat.
- **Table, keyboard, hover:**
  - every chart has a Chart | Table toggle (a real `<table>`), and the skill chart is itself a table;
  - each chart is one tab stop with ← → Home End over weeks or segments;
  - the tooltip shows the value first and is built with `textContent`, and tooltips never gate.
- **EN/IT formats:** `Intl` with `timeZone: 'Europe/Rome'`:
  - numbers: 12,345.6 / 12.345,6, and `it-IT` leaves four-digit numbers ungrouped ("1180"), per CLDR;
  - currency: €45,000 / 45.000 €, with axes at €45k / 45 k€;
  - dates: 23 Dec 2026 / 23 dic 2026, and weeks "w/c 21 Dec" / "sett. dal 21 dic";
  - changes: +3 pts / +3 pp.
- **Phone:** **the same order as desktop**, the top 10 skills before "Show all 50", the Δ column dropped (it stays in the expanded row), and full-width pickers. Verified at a 500px viewport.
- **Chart palette:** validated with `validate_palette.js` on the app's sheets:
  - **Slots:** ink `#3549AC`/`#4961C7`, plum `#BD60B6`/`#93398E`, cyan `#18C2E2`/`#0196B0`.
  - **CVD separation:** worst ΔE 11.5 light / 10.3 dark. **Normal vision:** worst 24.0 / 16.0.
  - **Relief rule binding:** cyan is 2.1:1 on white and plum 2.6:1 on navy. No three hues clear 3:1 on both sheets, so direct labels and table views are mandatory.
  - **Ink ramp:** 100–900, with ordinal steps light 400/600/700/900 and dark 700/500/300/100.
  - **Never in a chart:** yellow, vermilion, green and status colours. Δ is an ink arrow.
- **Library:** **hand-rolled `d3-scale` + `d3-shape`**, confirming research 22's lean:
  - `charts.mjs` is pure (data in, SVG string out) and renders complete SVG in plain Node with no DOM (`ssr-check.mjs`), as a Server Component will;
  - the module plus d3 is 16.6 KB min+gz, and production ships none of it to the client, only a small hover/keyboard island;
  - visx isn't needed: its React primitives add nothing over strings here;
  - charts render at four widths (360/560/820/1100), and a container query picks one, because the server cannot measure.

**Written back:**
- **[DESIGN.md](../../../DESIGN.md)** and the `.impeccable/design.json` sidecar:
  - chart tokens and the palette with its validator results;
  - number/date formats;
  - the Market insights page layout;
  - components: Insight panel, Charts (form per metric, marks, render widths, island), Thin-sample mark, Skill bar table, Insights states;
  - the new Do's and Don'ts.
- **[ADR 0025](../../adr/0025-market-insights-catalogue-and-aggregation.md)**, amended:
  - the **`remote_italy_ok`** count scope;
  - a new **`skill_share`** metric (the "asked in" bar, also used by ADR 0020's gap wording);
  - **`new_jobs` weekly sums** written onto the downsampled Monday row (`bucket = 'week'`). Found here: keeping only Monday's daily count would have broken the weekly columns after 90 days;
  - about 1.6–1.8M rows a year;
  - the label table extended with the page copy (EN/IT).

**New Phase 0 checks:**
- `charts.mjs` (d3-scale + d3-shape) rendering inside a React Server Component on OpenNext/workerd, with no d3 code in the client chunks;
- `pnpm bench:insights` rerun with four count scopes plus `skill_share` (batch durations against 30 s, rows written);
- the container-query width pick in the deployed CSS.
