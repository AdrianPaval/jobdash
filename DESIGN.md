---
name: jobdash
description: A bilingual job dashboard run like registered post. Every application is sorted, stamped and tracked.
colors:
  rail: "#17306B"
  rail-raised: "#22408A"
  rail-text: "#C9D3EA"
  rail-line: "#3D5AA0"
  on-rail: "#FFFFFF"
  ground: "#EEF2F7"
  sheet: "#FFFFFF"
  ink: "#141A26"
  mute: "#566177"
  line: "#D9DFE8"
  line-soft: "#EDF0F5"
  selected: "#E6EDFA"
  hover: "#F5F8FC"
  postal-yellow: "#FFCB05"
  on-yellow: "#1A1A1A"
  yellow-soft: "#FFF4C2"
  ok: "#116B47"
  ok-bg: "#E4F2EB"
  ok-line: "#A9D3BD"
  miss: "#B8321C"
  miss-bg: "#FBE9E5"
  stamp: "#17306B"
  focus: "#17306B"
  rail-dark: "#0A1430"
  rail-raised-dark: "#1A2C5E"
  rail-text-dark: "#B4C0DA"
  rail-line-dark: "#2A3B6B"
  ground-dark: "#0E1526"
  sheet-dark: "#141D33"
  ink-dark: "#E6EAF2"
  mute-dark: "#9AA6BD"
  line-dark: "#2A3652"
  line-soft-dark: "#1D2740"
  selected-dark: "#1F2F57"
  hover-dark: "#18233D"
  yellow-soft-dark: "#3A3212"
  ok-dark: "#5BD69B"
  ok-bg-dark: "rgba(91,214,155,.12)"
  ok-line-dark: "rgba(91,214,155,.38)"
  miss-dark: "#FF8A73"
  miss-bg-dark: "rgba(255,138,115,.12)"
  stamp-dark: "#A9BEF2"
  focus-dark: "#FFCB05"
  button-ink: "#17306B"
  button-ink-hover: "#22408A"
  on-button-ink: "#FFFFFF"
  button-ink-dark: "#A9BEF2"
  button-ink-hover-dark: "#C1D4FF"
  on-button-ink-dark: "#0A1430"
  chart-1: "#3549AC"
  chart-2: "#BD60B6"
  chart-3: "#18C2E2"
  chart-1-dark: "#4961C7"
  chart-2-dark: "#93398E"
  chart-3-dark: "#0196B0"
  ink-100: "#E2EBFF"
  ink-200: "#C1D4FF"
  ink-300: "#A0BDFD"
  ink-400: "#81A2F0"
  ink-500: "#6588DE"
  ink-600: "#4B6ECC"
  ink-700: "#3556B1"
  ink-800: "#233F94"
  ink-900: "#142A72"
  outage-wash: "rgba(86,97,119,.12)"
  outage-wash-dark: "rgba(154,166,189,.13)"
typography:
  display:
    fontFamily: "Titillium Web, Source Sans 3, sans-serif"
    fontSize: "46px"
    fontWeight: 700
    lineHeight: 1
    fontFeature: "tnum"
  headline:
    fontFamily: "Titillium Web, Source Sans 3, sans-serif"
    fontSize: "26px"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.005em"
  title:
    fontFamily: "Titillium Web, Source Sans 3, sans-serif"
    fontSize: "23px"
    fontWeight: 700
    lineHeight: 1.2
  row-title:
    fontFamily: "Source Sans 3, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 700
    lineHeight: 1.3
  body:
    fontFamily: "Source Sans 3, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.45
    fontFeature: "tnum"
  meta:
    fontFamily: "Source Sans 3, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: "Source Sans 3, system-ui, sans-serif"
    fontSize: "12.5px"
    fontWeight: 600
    lineHeight: 1.45
  tag:
    fontFamily: "Source Sans 3, system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 700
    lineHeight: 1.45
rounded:
  hair: "2px"
  tag: "3px"
  chip: "4px"
  control: "6px"
  sheet: "8px"
  pill: "999px"
spacing:
  xxs: "4px"
  xs: "6px"
  sm: "8px"
  md: "12px"
  lg: "14px"
  xl: "20px"
  page: "24px"
  plane: "26px"
components:
  button-next:
    backgroundColor: "{colors.postal-yellow}"
    textColor: "{colors.on-yellow}"
    typography: "{typography.row-title}"
    rounded: "{rounded.control}"
    padding: "8px 14px"
  button-ink:
    backgroundColor: "{colors.button-ink}"
    textColor: "{colors.on-button-ink}"
    typography: "{typography.row-title}"
    rounded: "{rounded.control}"
    padding: "8px 14px"
  button-ink-hover:
    backgroundColor: "{colors.button-ink-hover}"
  button-secondary:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.ink}"
    typography: "{typography.row-title}"
    rounded: "{rounded.control}"
    padding: "8px 14px"
  button-secondary-hover:
    backgroundColor: "{colors.hover}"
  chip-ok:
    backgroundColor: "{colors.ok-bg}"
    textColor: "{colors.ok}"
    typography: "{typography.label}"
    rounded: "{rounded.chip}"
    padding: "0 7px"
    height: "20px"
  chip-gap:
    backgroundColor: "{colors.miss-bg}"
    textColor: "{colors.miss}"
    typography: "{typography.label}"
    rounded: "{rounded.chip}"
    padding: "0 7px"
    height: "20px"
  chip-opt:
    backgroundColor: "transparent"
    textColor: "{colors.mute}"
    rounded: "{rounded.chip}"
    padding: "0 7px"
    height: "20px"
  toggle:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "8px 12px"
  input-search:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "9px 12px"
  nav-item:
    backgroundColor: "transparent"
    textColor: "{colors.rail-text}"
    rounded: "{rounded.control}"
    padding: "9px 10px"
  nav-item-active:
    backgroundColor: "{colors.rail-raised}"
    textColor: "{colors.sheet}"
  count-badge:
    backgroundColor: "{colors.postal-yellow}"
    textColor: "{colors.on-yellow}"
    rounded: "{rounded.chip}"
    padding: "0 7px"
  table-row-selected:
    backgroundColor: "{colors.selected}"
  queue-item:
    backgroundColor: "{colors.sheet}"
    rounded: "{rounded.sheet}"
    padding: "12px 14px"
  detail-panel:
    backgroundColor: "{colors.sheet}"
    padding: "26px"
    width: "400px"
  insight-panel:
    backgroundColor: "{colors.sheet}"
    rounded: "{rounded.sheet}"
    padding: "16px 18px 14px"
  view-toggle-pressed:
    backgroundColor: "{colors.selected}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "3px 9px"
  thin-mark:
    backgroundColor: "transparent"
    textColor: "{colors.mute}"
    typography: "{typography.label}"
    rounded: "{rounded.tag}"
  bar-required:
    backgroundColor: "{colors.ink-700}"
    rounded: "{rounded.chip}"
    height: "12px"
  bar-other:
    backgroundColor: "{colors.ink-300}"
    rounded: "{rounded.chip}"
    height: "12px"
---

# Design System: jobdash

## Overview

**Creative North Star: "Raccomandata"**

Every application is a registered letter. The user sorts jobs, stamps the ones worth sending and tracks them down an ordered list, the way a post office handles registered mail. The world borrows the post's materials rather than its nostalgia. An ink-blue rail frames the app. Cards and the table sit on white sheets over an airmail-pale ground. Postal yellow marks only what should be done next, and a circular postmark cancels each saved job with its date and its place in the queue.

This is a working tool first and a showcase second, so the system is dense, quiet and exact. Every number shares one tabular voice, and every match state carries a shape and an icon as well as a colour, so it holds up on a compressed screen-share and on a phone. Depth is almost absent: sheets on a ground, and a single raised plane for the job in focus. The owner rejected four looks: a generic SaaS template, anything flashy (gradients, glows, gratuitous motion), a cold spreadsheet feel and playfulness (illustrations, emoji, gamification).

The production build is Next.js on Cloudflare (TypeScript, next-intl EN/IT). Tokens are CSS custom properties declared in Tailwind CSS v4 `@theme`, with each frontmatter key becoming `--color-<key>`, `--radius-<key>` and so on. Each holds its light and its dark value in one `light-dark()`, so there are no `-dark` names in the code. Tailwind's own colours, font sizes, corners and shadows are switched off. Spacing uses Tailwind's 4px scale. Components come from shadcn/ui (Radix primitives underneath), restyled with these tokens and never left on shadcn defaults. Icons are Lucide. Fonts are self-hosted through `next/font`: Titillium Web 600/700 for display and Source Sans 3 400/600/700 for UI. No Google Fonts stylesheet loads at runtime, because the CSP is static (ADR 0015).

**Key Characteristics:**
- Ink-blue rail, airmail-pale ground, white sheets: three tonal layers, one raised plane.
- Postal yellow is reserved for the next action.
- Match states use shape, icon and colour together: filled green with a check, vermilion outline with an X, dashed grey.
- An exact-length match meter, with one segment per required skill.
- Tabular figures for every number, and Titillium Web for every large figure.
- The postmark is the signature, and it appears only on saved jobs.

## Colors

A cool postal palette: one deep ink blue for structure, one hot yellow for the next action, and a paired green and vermilion for match state. Everything else is a blue-tinted neutral.

### Primary
- **Postal Ink Blue** (#17306B): the rail on desktop and the top bar on phone, the checked box of a pressed toggle, the postmark ink and the light-theme focus ring. **Raised Ink** (#22408A) marks the active nav item and the rail's form controls. **Rail Rule** (#3D5AA0) draws their borders, and **Rail Text** (#C9D3EA) carries idle labels on the rail.

### Secondary
- **Postal Yellow** (#FFCB05) on **Near Black** (#1A1A1A): the next action only. That covers the Apply next count in the nav, the Save to Apply next button and the "next" tag at the head of the Apply next list. **Pale Yellow** (#FFF4C2) is a tint, used only to highlight search hits inside text.

### Tertiary
- **Match Green** (#116B47) on **Green Wash** (#E4F2EB) with a **Green Rule** (#A9D3BD) border: skills on your CV, the filled meter segments and the "new" tag.
- **Vermilion** (#B8321C) on **Vermilion Wash** (#FBE9E5): a required skill that is missing from your CV. Use it nowhere else.

### Neutral
- **Airmail Ground** (#EEF2F7): the page behind everything.
- **Sheet White** (#FFFFFF): the table, queue items, inputs, buttons and the detail plane.
- **Letter Ink** (#141A26): primary text.
- **Franking Grey** (#566177): metadata, column headers, the scope line and unmatched chips. It passes AA on both ground and sheet.
- **Ruling** (#D9DFE8) and **Faint Ruling** (#EDF0F5): sheet borders, and the dividers between rows.
- **Selected Blue** (#E6EDFA) and **Hover Wash** (#F5F8FC): row selection and row hover.

The dark theme keeps the same roles with a night-post palette (see the `-dark` tokens). The ground and sheet are deep navy. Green and vermilion lighten to #5BD69B and #FF8A73 over translucent washes. The postmark ink turns pale blue (#A9BEF2), and the focus ring switches to Postal Yellow. Light is the default theme because it stays legible on a compressed screen-share in daytime interviews. Dark follows `prefers-color-scheme`, and a manual override is saved in a cookie, per browser (System, Light or Dark).

### Named Rules
**The Next Action Rule.** A solid Postal Yellow fill appears only on the next action: the Apply next count, the Save button and the "next" tag. In the dark theme, yellow is also the focus ring, for contrast. Text selection uses it as well. The pale tint marks search hits. These three exceptions were confirmed by the owner on 2026-12-23. No other use is allowed.

**The Vermilion Means Missing Rule.** Vermilion marks only a missing required skill. Errors, destructive actions and alerts must not borrow it, or the meaning of a gap chip blurs.

### Chart palette

Decided in [Prototype the market insights page](docs/planning/issues/24-prototype-market-insights-page.md) and validated with the `dataviz` skill's `validate_palette.js`, run against the sheets the charts sit on (Sheet White `#FFFFFF`, night sheet `#141D33`). The hues sit in the arcs that the reserved colours leave free: ink 270°, plum 330°, cyan 216° (OKLCH), well away from yellow (90°), vermilion (32°) and green (160°). Each slot is at least ΔE 20 (OKLab ×100) from every reserved colour of its theme. Postal Ink Blue itself is too dark for a series (L 0.33), so slot 1 is a lighter step of the same ink.

| Slot | Light | Dark | Use |
|---|---|---|---|
| 1 · ink | `#3549AC` | `#4961C7` | every single-series chart; the first series |
| 2 · plum | `#BD60B6` | `#93398E` | the second series |
| 3 · cyan | `#18C2E2` | `#0196B0` | the third series |

**Validator results** (adjacent and all-pairs give the same verdict for three slots):
- **Light:** lightness band and chroma floor pass. Worst CVD separation is ΔE 11.5 (deutan, cyan vs plum), against a target of 8. Worst normal-vision pair is ΔE 24.0 (plum vs ink), against a floor of 15. Contrast on white: ink 7.8:1, plum 3.8:1, cyan **2.1:1 (relief)**.
- **Dark:** band and chroma pass. Worst CVD separation is ΔE 10.3 (deutan, plum vs ink). Worst normal-vision pair is ΔE 16.2 adjacent and 16.0 all-pairs (cyan vs ink). Contrast on the night sheet: ink 3.05:1, plum **2.6:1 (relief)**, cyan 4.8:1.
- **No three-hue set clears 3:1 on both sheets:** on white, 3:1 forces every slot below L≈0.6, where blue, cyan and plum collapse under CVD. So the **relief rule** is binding: every chart that uses slot 2 or 3 ships direct labels and its table view, which every chart here does anyway.

**Three slots, never more.** A chart needing a fourth series folds into "Other", is faceted, or becomes a table. Slots are assigned in order and follow the entity: Remote is always slot 1 and Open to Italy slot 2, whatever the filters.

**Ink ramp (sequential and ordinal):** one hue (266°, the rail's), steps 100 (`#E2EBFF`) to 900 (`#142A72`). For continuous magnitude, use the full ramp. For **ordered buckets** (seniority), use four steps validated with `--ordinal`. Each passes: monotone lightness, adjacent ΔL ≥ 0.06, one hue, light end ≥ 2:1:
- light **400 / 600 / 700 / 900**, light end `#81A2F0` at 2.51:1 on white;
- dark **700 / 500 / 300 / 100**, reversed, with the end nearest the surface `#3556B1` at 2.49:1 on the night sheet.

"Not stated" is never a ramp step: it is a Faint Ruling fill with a dashed Franking Grey edge.

**Labels inside fills** (chosen by APCA): light 400 takes Letter Ink, and 600, 700 and 900 take white. Dark 700 and 500 take white, and 300 and 100 take Letter Ink.

**Two-part bars** (asked as required vs asked, not required) use ink 700 for the stronger part and ink 300 for the weaker in light; dark swaps them (300 strong, 700 weak), so emphasis always reads as the step furthest from the surface.

**Chart chrome:** gridlines are Faint Ruling hairlines and the baseline is Ruling. Ticks and axis text are Franking Grey, and direct labels and values are Letter Ink. Text never wears a series colour. The source-outage wash is `outage-wash` (Franking Grey at 12%; 13% of `#9AA6BD` in dark).

**Status colours are not used in charts.** A rise or fall is an ink arrow (↑ ↓ –) and a signed number ("+3 pts", IT "+3 pp"), never green or red, because green and vermilion already mean on or off your CV.

## Typography

**Display Font:** Titillium Web 600/700 (falls back to Source Sans 3, then sans-serif)
**Body Font:** Source Sans 3 400/600/700 (falls back to system-ui, then sans-serif)

**Character:** Titillium Web has the squared, engineered feel of a franking machine, which suits titles and big numbers. Source Sans 3 is a calm, very legible working face for dense UI, and it handles long Italian strings well.

### Hierarchy
- **Display** (700, 46px, line-height 1): the detail panel's match figure. The % sign is set at 22px.
- **Headline** (700, 26px, line-height 1.2, -0.005em): page titles, 22px on phone. The same size and weight sets the position numbers in the Apply next list.
- **Title** (700, 23px, line-height 1.2): the job title in the detail panel. The wordmark uses 21px (19px in the phone's top bar), and empty-state heads use 17px.
- **Row title** (Source Sans 3 700, 15px, line-height 1.3): job titles in table rows and queue items. Once a row has been seen, its title drops to 600 and a slightly muted ink.
- **Body** (400, 15px, line-height 1.45): base UI text.
- **Meta** (400, 13px): company, location, posted date and folded sub-lines.
- **Label** (600, 12.5px): column headers, chips, the legend and the rail footer. The detail panel's section labels use 700 in sentence case, never uppercase.
- **Tag** (700, 11–11.5px): the "new" tag, the "next" tag and the count badge.

### Named Rules
**The One Numeric Voice Rule.** Every number uses tabular figures (`font-variant-numeric: tabular-nums` on the body). This covers percentages, salaries, counts, dates and queue positions. Any number set large is set in Titillium Web. This deliberately overrides the `dataviz` default of a system sans with proportional hero figures: Titillium's figures are already engineered, and one voice across table and tile matters more here.

**Number and date formats.** Format with `Intl` in `en-GB` or `it-IT` and always `timeZone: 'Europe/Rome'`, because Workers run in UTC.
- **Numbers:** EN 12,345.6 and IT 12.345,6. Italian does not group four-digit numbers (1180, then 12.345), per CLDR. Accept it, don't force it.
- **Currency:** EN €45,000 and IT 45.000 €. Axis ticks use thousands: EN €45k and IT 45 k€.
- **Dates:** EN 23 Dec 2026 and IT 23 dic 2026. Week buckets read "w/c 21 Dec" and "sett. dal 21 dic".
- **Percentage-point changes:** EN "+3 pts" and IT "+3 pp", with ±0 for no change.

## Layout

The layout is a three-column app grid: a 216px ink rail, a fluid main column and a 400px detail plane. The main column is padded 22px top and 24px at the sides, with 80px at the bottom. Spacing runs on a 4px base, mostly in 8, 12 and 14px steps. Toolbar gaps are 10px. Cells are padded 11px vertically and 12px horizontally. The detail plane has 26px of inner padding, and its section labels sit 22px above their lists. Density is high but never cramped. Each table row carries its title, folded metadata and a wrapping row of chips, separated by Faint Ruling.

Breakpoints:
- **≥1600px:** all six columns show (title, company, where, salary, match, posted), plus the postmark column.
- **1280–1599px:** company and location fold under the title as a meta sub-line.
- **1024–1279px:** the rail collapses to a 72px icon rail, which stays down to 768px, with the wordmark shortened to "jd" and the count badge pinned to the icon. Each icon shows its name in a tooltip on hover and on keyboard focus. The active-CV select moves into the page header. The detail plane narrows to 360px.
- **768–1023px:** the detail becomes a right slide-over sheet, `min(440px, 92vw)` wide, over a scrim of ink at 35% (black at 55% in dark). Escape or a Back button closes it. The salary column hides.
- **<768px:** an ink top bar holds the wordmark, the role under it, and the CV select. A four-slot bottom tab bar sits on a sheet, inset for the safe area. Table rows render as a list, with the title and chips on the left and the match on the right. Sort headers become a row of pills, which wraps. The detail opens as a full-screen sheet. Production should render a `<ul>` of rows here, not CSS-blocked table cells.

**Salary in Search** (2027-01-01, ticket 2.5): the column says euros a year in thousands, "€35–45k" / "35–45k €", with "≈" when we worked them out from another currency or period, and a muted "n/a" / "n.d." when nothing is stated. A daily rate stays one. An amount without a currency (RemoteOK) shows only in the detail, with "currency or period not stated". The detail gives the amount as it was stated, its yearly euros, and "read in the description" when a field didn't say it. The column shows from 1280px on. Below that the salary folds under the title, because the Italian table has no room for it beside the detail plane. It can't be sorted yet.

### Market insights page

Layout "A · Brief", picked by the owner on 2026-12-23. It runs as one reading column in the main area, and it has no detail plane.

Tickets 2.2 and 2.3 built points 1 to 6 (2026-12-31), and 2.4 the trends: New jobs, the skills' expanded rows and the Δ (2027-01-01). New jobs takes the full width until it has a neighbour. Salary came with 2.5 (2027-01-01), and takes the full width too. The rest arrives with its own ticket: Top roles, the other panels and the footer with 2.6. Until then nothing holds their place.

1. **Page title.**
2. **Toolbar row**, the only filter row. Every panel below follows it.
   - **Role picker:** a Select. It defaults to the active CV's target role, and the option is suffixed "· your CV's target". "All tech roles" is role 0. Each option carries its number of jobs in the current scope, "Front-end Developer (86)", so nobody has to open a role to find it empty (2026-12-31).
   - **Search's Remote and Italy toggles:** the same component, and the **same per-user state as Search** (`user_pref.scope_remote`/`scope_italy`, both on by default, ADR 0026), so changing them here changes Search.
   - **Trends span:** a segmented control (6 mo / 1 yr / All, default 1 yr) at the right. It scopes only the trend charts, and is hidden until trends exist.
3. **Scope line:** the scope summary, "as of <date>", "since <launch>" while there are fewer than 90 days of history, and the demo label.
4. **Headline sentence** (Titillium 600, 21px, max 58ch). For example: "255 full-stack developer jobs in the last 90 days: remote and open to Italy. Your CV covers 71% of what they ask for." The page writes the role first, "Front-end Developer: 86 jobs in the last 90 days, remote and open to Italy.", because a role's name can't be bent into the middle of a sentence in two languages. Under 90 days of history it says "since 27 Dec 2026" instead (2026-12-31). Below it, one Meta line of definitions.
5. **Market-fit card**, only when the role is the active CV's target role. It shows the figure, "covers 14 of the top 30 skills", up to six gap chips, and a link to the CV page.
6. **Most requested skills:** the skill bar table at full width. It shows 15 rows (10 on phone), then "Show all 50". On role 0 it sits two-up with **Top roles by demand**.
7. **Two-up panels:** New jobs | Remote and Italy share, then Salary | (Seniority mix over Days until the employer closed it).
8. **Footer:** the source-mix line and the attribution line, with links to Data sources and "How insights are computed".

Breakpoints follow the app:
- **≥1280px:** two-up panels.
- **1024–1279px:** the icon rail.
- **<1024px:** panels stack one per row.
- **<768px:**
  - the role select and the toggles take full-width rows, and the span control becomes a full-width segmented row;
  - the skill table drops its Δ column (Δ stays in the expanded row);
  - the page keeps desktop's order.

### CV pages

Decided in [Prototype the CV builder](docs/planning/issues/27-prototype-cv-builder.md) on 2026-12-23 (structure "B · Paper", plane "B2 · Tray").

**CVs list:** a ledger of 8px-radius sheets on a 96px | fluid | actions grid.
- **Thumbnail:** the CV's first page in its template, read-only, 96 by 136px. Made of HTML, so the list doesn't load the PDF code. Pressing it opens the CV, and screen readers skip it: the name beside it is the link (2027-01-02, [#27](https://github.com/AdrianPaval/jobdash/issues/27)).
- **Name line:** the name, the EN/IT tag, the Active tag, and "Needs repair" when the CV needs repair.
- **Meta line:** the target role (or "No target role"), the skill count and "Last edited 21 Dec 2026, 19:40".
- **"Cloned from <name>"** links one level up.
- **Fit line:** the market-fit figure with its scope, shown only when the CV has a target role and the pool is big enough.
- **Row actions:** Make active (absent on the active row), Duplicate, and Delete as an icon button whose label names the CV.
- **Order:** the active CV first, then by last edited, newest first. A fresh clone therefore lands second.
- **Header:** New CV, Import from PDF or DOCX, and the count ("3 of 5 CVs").
- **Unfinished imports** sit in their own group above the ledger (see Components).
- **"Original file: <name>"** on a CV made from an import.
- **Scope line:** "Your match scores and Apply next use the active CV", plus the demo label for guests.

**CV editor:** the page itself is the editor, in the main column, with the plane beside it.
1. **Header:** "← All CVs", then the CV name, its language tag, the Active tag or a Make active button, and "Cloned from".
2. **Translate notice** (cross-language clones only; see Components).
3. **Bar:** sticky at the top of the column. In order: the save status, "N things to check", then at the right CV details (below 1024px only), "Tailor for a job…", Duplicate and Export PDF. Where the bar is narrower than 45rem, Duplicate is its icon only, with its name in the tooltip, so the bar stays one row (2027-01-02, [#27](https://github.com/AdrianPaval/jobdash/issues/27)). The field status line has a line of its own under them, always there, so nothing moves when a field gets or loses the focus (2027-01-01, [#26](https://github.com/AdrianPaval/jobdash/issues/26)).
4. **The page:** the CV in its template at real proportions on a white sheet, with every printed field editable in place.

**Plane (B2):** the 400px detail plane, in this order:
1. **Suggestions for a job,** only while Tailor's result is open.
2. **CV settings:** a collapsed `<details>` whose summary reads "Frontend developer · EN · Letter".
3. **Market-fit card,** with the market review inside it.
4. **Skills and languages:** the skill picker and one row per skill.

Entry details live in the tray on the page, not in the plane.

Breakpoints:
- **≥1024px:** the plane is a static aside.
- **768–1023px:** the plane becomes the slide-over sheet, opened from the bar's "CV details" button (`aria-expanded`) and closed with ×, the scrim or Escape. Focus returns to the button.
- **<768px · read-mostly:** the page can't be edited; CV settings and skills can (amended 2026-12-25).
  - **Order:** the header and the translate notice; one Meta line ("On a phone you can edit your skills and settings, check and export. To edit the text, use a tablet or computer."); Export PDF (Ink), Make active and Duplicate; the page to read; the market-fit card; CV settings; the skill picker and skill rows.
  - **AI:** no AI entry point, except CV import, which works in full.
  - **Export:** opens the proof sheet full-screen.
  - **CVs list:** rows keep all their actions; the thumbnail is 64px and the actions wrap under the row.

**CVs empty state** ("N1 · Plain sheet"): one 720px sheet.
- **Text:** the heading "No CV yet", then one sentence on what the active CV does.
- **List:** "A CV turns on", followed by three items: a match % on every job, market fit for your target role, and "Re-sort by match" in Apply next.
- **Actions:** New CV (Ink), which opens the New CV dialog, and Import from PDF or DOCX.

**CV pages in P1** (the CV form). Decided in [Decide how a CV gets into P1](docs/planning/issues/34-p1-cv.md) on 2026-12-25. The same addresses and components as above, with fewer parts. What isn't built is absent, never greyed out.
- **CVs list:** the same ledger without the thumbnail column. Name line and tags as above; the Meta line adds the skill count ("Frontend developer · 15 skills · Last edited 21 Dec 2026, 19:40"). Row actions are Make active and Delete. The header holds New CV and the count.
- **Empty state:** the N1 sheet with New CV only. Its list names a match % on every job and "Re-sort by match"; Import joins in P4. Market fit joined with issue #20 (2026-12-31).
- **One CV:** a single 720px column, no plane.
  1. The header: "← All CVs", the CV name, its language tag, and the Active tag or Make active.
  2. The save status (autosave, as in the editor).
  3. One Meta line: "Your skills and target role are all matching needs for now. Writing and exporting the full CV comes later." (IT: "Per ora bastano le competenze e il ruolo target per calcolare la corrispondenza. La scrittura e l'esportazione del CV completo arriveranno più avanti.") Removed in P3.
  4. CV settings, shown open: name, language, target role. The language keeps its note from ADR 0026.
  5. Skills and languages: the skill picker and the skill rows.
- **After Create CV,** the new CV opens with focus in the skill picker.
- **<768px:** the same column, fully editable.
- **In P2** the market-fit card joins the column, between CV settings and Skills, and the CVs list gains its fit line. Built with issue #20 (2026-12-31), after the page editor, so the card is in the plane, in the "CV details" sheet on a tablet and in the column on a phone:
  - **Scope:** the Remote and Italy toggles are the shared ones of Search and Market insights.
  - **Figure:** the percent in Display, "covers 7 of the top 19 skills", and one Meta line with the role, its jobs, the first day and the scope. It moves as soon as a skill is added or removed, saved or not.
  - **Lists:** "Missing from this CV" and "On this CV", in order of demand, each chip with its share. Six show, and a text button shows the rest.
  - **Too few jobs:** no figure. The "n = 9, too few to show" mark, the reason, a button for each scope that has enough jobs, and the role picker.
  - **CVs list:** "Market fit 42% · remote and open to Italy" for a CV with a figure, and nothing for the others.
- **In P3** the page editor takes the main column, and settings and skills move into the plane. Built with issue #24 (2026-12-31): from then on this column is what a phone shows, with one Meta line, "On a phone you can edit your skills and settings. To edit the text, use a tablet or computer.". CV settings are folded there too.
- **The page on a phone** (issue #25, 2027-01-01): to read, as wide as the screen, not the printed sheet made smaller, whose text would be 6px. The Letter template's words, order and serif headings on a white 8px sheet; the name 26px, text 16px, dates and places 14px. Empty fields and sections are absent, and web addresses are links. The Meta line above it: "On a phone you can read your CV, and change its settings and skills. To edit the text, use a tablet or computer.", then the link "Go to settings and skills", because they come after the whole CV. With [#26](https://github.com/AdrianPaval/jobdash/issues/26) (2027-01-01) the line reads "On a phone you can read your CV, export it, and change its settings and skills. …", and Export PDF (Ink, the full width) stands between it and the link.

**View sent CV** ("V2 · Full page"): its own page, reached from an application.
- **Header:** "← Back to the application", the title "Sent CV" with a dashed "Read-only" tag, and a Meta line naming the job, the company and "Sent on 20 Dec 2026". The page is reached from the CV sent card.
- **Note:** an info line above the page: "Rendered with today's template (Letter). The content is as it was when you recorded it, on 20 Dec 2026." The date is when the CV was recorded, not the date sent (ADR 0029).
- **Page:** the frozen snapshot at full size (an 820px column).
- **Side sheet (300px):**
  - Download PDF (Ink) and the file name;
  - "Frozen when sent": CV name, target role, language and skill count;
  - "Open the current CV: <name>", or, if that CV was deleted, "The original CV was deleted. This copy stays as long as the application does."
- **<1280px:** the side sheet stacks under the page. **On a phone** it comes first, with Download PDF on top, and the CV is shown to read, as wide as the screen, like the page of a CV (2027-01-02).
- **A copy that can't be read** shows one line in place of the page, and no download (2027-01-02).

### Applications pages

Decided in [Prototype the Applications page](docs/planning/issues/33-prototype-applications-page.md) on 2026-12-24. States, order and copy are in [ADR 0029](docs/adr/0029-application-tracker.md).

**Applications list** (row "A · Strip under the title"): one list of 8px-radius sheets, no groups.
- **Header:** the title and "Add a job by hand". Under it, the **Active | Finished** segmented control (the one of the Account page: a radio group, the chosen segment Selected Blue), each with its count, then one Meta line naming the order. The address holds the view, so Back returns to it.
- **Row, three columns:** the title as a link with company and place; the tracking strip with "6 days ago" or "No reply for 24 days" under it; the next step's date (Titillium 17px) with its label, or "No next step". Finished rows drop the third column.
- **<1280px:** the strip moves under the title, and the next step stays at the right. **<768px:** one column, with the next step last, under a Faint Ruling line.

**An application's page** ("A · Its own page"), up to 1180px wide, in this order:
1. **Header:** "← All applications", the title, then company, place, "External" and the days figure.
2. **Next step,** across the full width ("C · Across the top"). Not on a finished application.
3. **History:** the strip, "Edit history", and "What happened next?".
4. **Two columns** (fluid | 340px): Notes and The job at the left; CV sent and "Delete application" at the right.
- **<1024px:** one column: next step, history, CV sent, notes, the job, delete.
- **A saved job's page** (after "Not sent after all", or opened from Apply next) says "Not sent yet. It's in Apply next." with "Mark as sent" in place of the strip. It has no CV sent card or delete button, and the back link reads "← Apply next".

**Empty states:**
- **No applications** ("A · Plain sheet"): a 720px sheet like the CVs one. The heading, one sentence, three points, then "Go to Apply next" (Ink; "Search jobs" when nothing is saved) and "Add a job by hand". The Active | Finished control is hidden.
- **Nothing active / nothing finished:** a smaller sheet with one line. "Nothing active" adds "Go to Apply next".
- **At the cap:** the dialog stays open and shows the cap line above its buttons (2027-01-02, was under the header).

## Elevation & Depth

Depth comes from tonal layers, not shadow. The ground sits behind, white sheets sit on it with a 1px Ruling border, and the rail is a solid ink field. Exactly one surface is raised at a time: the detail plane (the job detail on Search, the CV details plane in the editor). On wide screens it is a static aside, and below 1024px it is a slide-over sheet over a scrim. Same component, same shadow. The PDF proof sheet is the same sheet component opened from the right, at `min(640px, 94vw)`.

### Shadow Vocabulary
- **Plane** (`box-shadow: -10px 0 28px rgba(16,24,40,.10)` light, `-10px 0 28px rgba(0,0,0,.45)` dark): cast leftward from the detail plane or sheet only.

### Named Rules
**The Two Planes Rule.** Only the detail panel and its sheet form cast a shadow; the PDF proof sheet is that sheet form. Cards, the table, queue items, buttons, chips, menus, dialogs and toasts all stay flat and get a border instead.

## Shapes

Corners are small and practical, and they scale with an element's size. Meter segments and search highlights use 2px. Tags and checkboxes use 3px. Chips, the count badge and the reorder arrows use 4px. Controls (buttons, inputs, toggles, selects, nav items) use 6px. The table and queue items, the large sheets, use 8px. Sort headers on phone are the only full pills (999px). The postmark is the one circular form in the system: a 1.6px double ring, rotated -12°, with three cancel waves to its right at card and panel sizes. Border weight carries meaning. A 1px border is structure. The 1.5px border on a gap chip and on a meter segment marks state. A dashed border means optional.

## Components

### Buttons
Buttons are firm and plain: a weight-700 label, a 6px radius and no shadow.
- **Shape:** 6px radius, 8px × 14px padding, a 16–18px Lucide icon at a 7px gap.
- **Next (Save to Apply next):** Postal Yellow fill and border with Near Black text. Hover darkens it slightly (brightness .96). Once saved, it becomes a secondary button reading "Saved · Apply next #n", which unsaves on press. In a row of Search the button is a plain 38px one with a bookmark, because 25 yellow buttons would leave no next action. The postmark then takes its place, and unsaves on press (2026-12-28).
- **Ink (Sign in, New CV, Download PDF):** the main action where yellow isn't allowed. Postal Ink Blue fill and border with white text, and Raised Ink on hover. In dark, the pale blue of the postmark (#A9BEF2) with night-rail text, because the rail's own navy disappears on a dark sheet.
- **Secondary (Open posting, Re-sort by match):** Sheet White with a Ruling border and Letter Ink text. Hover fills it with Hover Wash.
- **Small (Apply in a job row):** 4px × 8px padding, weight 600.
- **Reorder arrows:** 32×28px on desktop and 40×40px on phone, with a 4px radius and a Ruling border. They are disabled at 35% opacity at either end of the list.

### Chips
Chips are custom Badge variants (ok, gap, opt). A chip shows a skill's state by shape and icon as well as colour.
- **Style:** 12.5px label, 18px line height, 7px horizontal padding and a 4px radius. Chips wrap with a 4px gap.
- **ok (on your CV):** Green Wash fill, Green Rule border, Match Green text at weight 600 and a check icon.
- **gap (missing, required):** Vermilion Wash fill with a 1.5px Vermilion border, an X icon and weight-600 text.
- **opt (missing, preferred or unspecified):** a transparent fill with a dashed Ruling border and Franking Grey text. A non-required skill that is on your CV keeps the dashed border but takes the ok colours and check icon. In the detail panel, preferred skills carry a small "preferred" suffix.
- **In a row:** the first 8, technical skills first, then "+4" for the rest. The detail panel has them all under "Skills" (2026-12-27).
- **Until we know which skills are required** (issue #13), there are two states: on your CV (ok colours and check, with the dashed border) and missing (the dashed grey one). No gap chips and no years hint. Without a CV every chip is the dashed one, without state text (2026-12-28).
- Every chip ends with screen-reader-only state text (", missing, required"; until issue #13 only ", missing" or ", on your CV"). A legend above the table pairs each state with its meaning.

### Toggles and segmented controls
- **Remote / Italy toggles:** shadcn Toggle with `aria-pressed`. Each is a sheet with a Ruling border, a 6px radius and 8px × 12px padding, holding a 16px box. When pressed, the border turns ink and the box fills ink with a white check. A plain-language scope summary follows the toggles ("Remote jobs open to Italy"), after the number of jobs found. While a search leaves jobs out, a "See all 655 open jobs" link sits beside it.
- **Language (EN/IT):** a ToggleGroup. A segmented control on the Account page, on a sheet like the theme's (2026-12-29, was in the rail and the phone's top bar). On the ink bar that a visitor sees, it is rail-bordered and the pressed segment is white with ink text.
- **CV select:** the browser's own select (2026-12-28, was a shadcn Select): a phone shows its own list, and long names are cut off with an ellipsis. On the rail and in the phone's top bar it sits on Raised Ink with a Rail Rule border. In the page header it sits on a sheet.

### Inputs / Fields
- **Search:** a sheet with a Ruling border, a 6px radius and a leading search icon in Franking Grey. Focus-within turns the border ink and adds a 1px ink outline. Pressing "/" focuses it from anywhere on the page, except behind an open sheet. It searches while you type, after a pause of 300ms.

- **Text size on a phone:** 16px in every field, because iOS zooms the page into a smaller one.
- **Form fields** (sign-in, dialogs): a weight-600 label over a sheet with a **Franking Grey** border, because Ruling has only 1.3:1 contrast and a field's edge needs 3:1. Same corners and focus as Search.
- **Select:** the browser's own, with the look of a form field (2026-12-28).
- **Help:** a Meta line in Franking Grey under the field.
- **Checkbox:** an 18px box with a 3px radius and a Franking Grey border. Ticked, it takes the Ink button's fill and check colour.

### Navigation
- **Rail:** nav items at weight 600 with an 18px icon at an 11px gap and 9px × 10px padding. Hover adds a 6% white wash. The active item is Raised Ink with white text. Pages that are not built yet stay visible at 70% opacity (4.9:1; 50% gives only 3.3:1), marked "later": in P1, Applications and Market insights. CVs is live from P1. Data sources left the rail for Account (2026-12-31), and Account is the current item on the pages reached from it. The role of whoever is signed in stands under the wordmark at every width (Owner, Member, Guest), with their email under it where the rail is 216px wide. The Apply next item carries the yellow count badge. The rail footer holds the active CV, Account and, last, Sign out (2026-12-29: the language and the theme moved to Account).
- **Phone:** an ink top bar, with the role under the wordmark, and a sheet-coloured bottom tab bar with four slots (icon over an 11.5px label). In P1 they are Search, Apply next, CVs and More; when Applications ships in P3 it takes the third slot and CVs moves into More. More is a page (`/more`): the pages the tabs have no room for (Account first), who is signed in, and Sign out. The active tab is Letter Ink, and the yellow count is pinned to the Apply next icon.

### Job table
A plain semantic `<table>`: the database sorts and pages, so there is no table library (2026-12-27, was TanStack Table). It sits on a white sheet with an 8px radius and a Ruling border.
- **Headers:** 12.5px, weight 600, Franking Grey. Each is a link to the sorted list, in a header cell with `aria-sort`. Title, company and posted sort; where is free text, so it doesn't. Below 1600px, where the company stands under the title, its sort link stands beside the title's in the same header cell. Pressing the sorted column turns the order round. The sorted column turns Letter Ink and shows a chevron, and unsorted chevrons appear only on hover.
- **Rows:** hover takes Hover Wash, selection takes Selected Blue, and focus draws an inset 2px ring. The focus itself is on the title, which is a link to the job, and the row draws its ring. The list is one tab stop (roving tabindex): ↑ ↓ Home End move between rows, Enter or Space opens the detail, and Tab goes on to that row's source and Apply. A click anywhere on a row opens it too.
- **Match cell:** a fixed grid with the meter right-aligned in 64px and the % in 3.2em, weight 700. Until issue #13 there is no meter, only the %. With too few known skills it is "—" in Franking Grey, with the reason as its tooltip. On phone it stands above Apply.
- **Order:** the best match first for whoever has an active CV with skills, or else the newest. The address names an order only once one was chosen (2026-12-28).
- **Source:** a line of its own under the title (and under the meta sub-line where that shows): "Source:" in Franking Grey, then the source's name as an underlined Letter Ink link, weight 600. Every row has it at every width, because the sources require the credit. When other sources list the job too, the line goes on: "· also on Remote OK, We Work Remotely", each name a link of the same kind and a stop of its own for Tab. A job from a company's own board reads "Fiordo · via Ashby", as one link. The detail panel has the same line.
- **Apply:** a small secondary button with an external-link icon at the end of the row, never yellow: that is for Next. It opens in a new tab.
- **Place unknown:** the Where column says "Not stated"; in the meta sub-line the place is left out.
- **Pages:** 25 jobs each. Under the list sit a secondary Previous button on the left, "Page 2 of 13" in the middle and a secondary Next button on the right; at either end the missing one is left out. The line above the list says which jobs these are ("26–50 of 306 jobs"). The whole search is in the address: `?q=…&scope=remote-italy&sort=title&dir=asc&page=2&job=123`. The scope is always there, so a shared link shows everyone the same. A new query, scope, sort or page closes the open job.
- **Seen rows:** the title drops to weight 600, so a row's state is recorded without an extra badge. Not built yet.

### Data sources page
`/sources`, for everybody who is signed in (2026-12-27), reached from Account's "Job sources" (2026-12-31). Above its title stands "← Back to Account", a Meta link in Franking Grey, as on every page reached from there. For the owner, a row of text links under the title joins it to the page where they manage the sources: Overview and Manage. One line says where the jobs come from. Below it is a white sheet, at most 720px wide, with one entry for each source:
- its name in Row title, as an underlined link with the external-link icon: this is the credit. Never a logo;
- a Meta line with the last run and how it went ("Last read: 27 Dec 2026, 04:17 · complete"), "Not read yet", or, for a source that is switched off, "No longer read. Its jobs close when they expire, or after 60 days.";
- open jobs, then what the last run read, added and closed, as label over value: four in a row, two by two on phone.

The sites that host companies' own boards (Ashby, Greenhouse, Lever, Recruitee, Workable) come after the others, one entry each, once they have a board: the name as above, "Hosts the job boards of these companies:", then each company between Faint Ruling hairlines, with its name at weight 600, the same Meta line and the same four numbers.

### Sources, for the owner
`/admin`, the Manage half of Data sources (2026-12-31, was beside the invites). Under the button that starts a run, one white sheet for each source (2026-12-30, was the runs alone). At its top one line says how it is doing, "878 open jobs · 20 of 200 requests today", with the switch "Read every day" at the end of the line, or below it on phone. The switch is a 40×22px slider with its state in words beside it, "On" or "Off", filled with Ink when on. Both words keep their room, so the slider never moves. What it did is said under it. Below a Faint Ruling hairline come its last 14 runs, to read only (2026-12-27): a table with started (with "Daily · 95 sec" or "By hand · 95 sec" below it: what started it, and how long it took), result, and the counts right-aligned. A result that isn't OK is bold, with our code for the problem below it ("http_503"). On phone each run is a list entry, with its counts in one Meta line.

Companies' boards stand under the name of their host, on one white sheet with a line for each: a chevron, the company at weight 600, and below it the last run ("27 Dec 2026, 04:17 · Failed · http_404") and its counts. The line is a native `<details>` that opens to the same as any source: state, switch and runs. One that is switched off says "Off" in its line. A company taken off the list keeps its line, marked "no longer on the company list", without a switch.

Last, "Waiting for permission": the sources whose terms ask for a written one, each with a disabled switch. The text above them says why, and describes each switch for screen readers.

A source that has ever been read ends with a secondary button, "Purge Jobicy" (2026-12-30), also under "Waiting for permission", because a permission can be withdrawn. It opens in place: what goes and what stays, a field for the source's name, an Ink "Delete its jobs", and Cancel. While the purge is under way, a line at weight 600 says so in the button's place and describes the switch, which is locked. A board says "being purged" in its line.

### Owner's invites and users
`/admin/invites` and `/admin/users` (2026-12-28). A row of text links under a Ruling hairline joins these two. The current one is Letter Ink with a 2px ink underline.
- **New invite:** a sheet at most 720px wide, two fields to a row (one on phone), with an Ink "Create invite". Once made, the link and the code appear below it, each in a boxed `code` with a small Copy button, under "Copy it now. It isn't shown again." The focus moves to that heading.
- **All invites, and users:** one white sheet each, an entry per invite or person between Faint Ruling hairlines, the same at every width. State in words at weight 600, never by colour, with the role beside it. Dates and the like in one Meta line, for a guest also "deletes on" and its date.
- **A user's actions:** small secondary buttons under the entry. What happened is said below them. Only Delete asks first: a flat 460px alertdialog that names the email, with focus on Cancel and an Ink Delete.

### Invite, sign-up and reset pages
The same narrow sheet as sign-in (2026-12-28). "Continue with GitHub" is a secondary button under a hairline and the word "or". GitHub's logo isn't used. While an invite link is checked, the page says "Checking your invite…" above the field for typing a code.

### Match meter
One segment per required skill (8×13px, 1.5px Match Green border, 2px radius, 2px gap), filled for each one you have. The meter is exactly as long as the job's required list. It is `aria-hidden`, and the cell carries the label instead ("88%, 3 of 3 required skills"). Waits for issue #13, which finds out what is required (2026-12-28).

### Detail panel
A static aside at ≥1024px (360px wide, 400px from 1280px), which says "Pick a job to read it here." while no job is open, or a shadcn Sheet (Radix Dialog) below that, with a scrim, Escape and a Back button. Opening a job moves the focus into the panel, so the arrows scroll it. Closing returns focus to the row. In order, the panel shows the title, two meta lines, the Display match figure with "match with <CV>" and the meter, the postmark if the job is saved, or the tracking strip if it was sent, the Save and Apply buttons (Apply as in the table: secondary, with the external-link icon) ("View application" replaces Save on a sent job, and a job not yet sent also gets "Mark as sent"), "Tailor a CV for this job" as a plain secondary button (not on phone), the required skills ("Required skills · 3/3") then the preferred and other skills, and last the description, sanitised, under its own section label. A job that has closed says "No longer listed".

**How the match is explained** (2026-12-28): under the figure, "Matches 3 of 6 skills" (from issue #13 on "4 of 5 required · 2 of 6 preferred"), then "How is this calculated?", which folds out in place with the weights. A native `<details>`, not a popover: it works by keyboard and in the phone's sheet with nothing on top of it.

### Apply next list
Saved jobs as an ordered list of 8px-radius sheets on a 44px | fluid | match | postmark | arrows grid. The position number is set in Titillium 26px, Franking Grey except at the head, which is Letter Ink and carries the yellow "next" tag. On phone, the postmark and match columns hide and the arrows sit side by side at 40×40px. Each row names its sources, as in Search. The last line is the reason, "Matches 3 of 6 skills"; on phone it begins with the match, "53% · Matches 3 of 6 skills" (2026-12-28).

- **Row actions:** "Mark as sent" (small, secondary, never yellow) and a "…" menu with Open posting, Notes and next step (always: it is the way to the first note, 2027-01-02), Edit details (external jobs) and Remove. On phone they share a line with the arrows.
- **External rows:** the "External" tag, "—" for the match, no chips, and a postmark like any saved job.
- **"No longer listed" group:** under the queue, a 17px heading with its count and one Meta line. Rows are flat on the ground with a dashed Franking Grey border and no number, match, postmark or arrows. Mark as sent, Notes and next step, and Remove are all visible.
- **After a row leaves,** focus goes to the next row and the toast offers Undo. An external row, and one with notes or a next step, asks first and has no Undo.

### Tracking strip
How a sent application's history looks, in the list, on its page and in the detail panel. Decided in [Prototype the Applications page](docs/planning/issues/33-prototype-applications-page.md).
- **Stops run in the order things happened,** never in fixed stations. Going back to Interviewing after an Offer adds one more stop at the right.
- **A stop:** an 11px ring (1.6px stamp ink), the state (13px) and its day (12.5px) in Franking Grey. A stamp-ink line joins the stops.
- **The current stop** is filled, with its state in Letter Ink 700. Rejected and Withdrawn end in a filled **square**. No colour codes the outcome.
- **More than five moves:** the list and the detail panel show the first, "3 more moves", and the last two. The application's page shows them all, wrapping to more lines.
- **It is an ordered list** labelled "History"; the marks are `aria-hidden`.
- **Last stop:** the short form, used on a Search row in the postmark column (headed "Saved or sent"): the filled mark, the state and the day. On phone it sits under the chips.

### Application marks
None of them uses yellow or vermilion.
- **"Overdue":** an 11px, weight-700 tag with a 1.5px Letter Ink border, after the next step's date.
- **"No reply for 24 days":** a clock icon and weight-700 Letter Ink text, in place of the days figure.
- **"No longer listed since 12 Dec":** an info icon and Meta text.
- **"External":** an 11px tag with a Ruling border.

### Application cards
- **What happened next?** Four buttons, one per other sent state: the likely next one secondary, the rest ghost. A press records the move as of today, and the toast offers Undo.
- **Next step:** the date (Titillium 23px), the label and "in 3 days", then Done and Change. Change turns the card into Day and What (optional) with Save and Cancel; Escape cancels. Done clears it, with Undo.
- **Notes:** an always-open textarea, up to 75ch wide and growing with its text. It autosaves like the CV editor, with the status beside the heading and the counter from 4,000 characters. The privacy hint sits under it.
- **CV sent:** the CV's name, its language tag, "Recorded on 8 Dec", View sent CV and Change; or "No CV recorded" and "Record the CV you sent".
- **The job:** the "No longer listed" note, source and match, the posting's text in a closed `<details>`, "See it in Search" while it's open, and Open posting. An external job has Edit details instead.

### Application dialogs
The same flat 460px dialogs as the CV ones. Confirm buttons are Ink.
- **Mark as sent** ("A · One CV field"): one Select (Suggested, Other CVs, No CV recorded) and Date sent, today by default. The browser's own date field follows the browser's language, so the day is written out under it, "Saturday, 2 January 2027" (2027-01-02). The option holds only the CV's name. Its reason ("Tailored for this job", "Your active CV") goes on the help line, because it would be cut off inside the field. A CV that needs repair is listed, disabled, with "(needs repair)".
- **Change the CV sent:** the same Select without the date, and "This replaces the copy you have now. Dates and state stay the same." No Undo, because the old copy is gone.
- **Edit history** ("B · A dialog"): one date field per move, with the day written out under it, and "Remove '<state>'" for the last one. Nothing changes until Save, and a line counts the moves to be removed. When Applied is the only move, "Not sent after all" takes Remove's place and acts at once.
- **Add a job by hand:** title, company, link (optional). The button is at the end of the title's line on both pages, or in the sheet while there are no applications. From Applications it adds the CV and Date sent, and confirms with "Add as sent". A link typed without "https://" gets it.
- **Edit details** (external jobs): the same three fields, from the "…" menu in Apply next and from The job on the application's page.
- **Delete, and Remove with notes:** alertdialogs with focus on Cancel.
- **Errors:** a weight-600 Letter Ink line under the field, a dashed ink border, and focus on the field. They name the limit: "It can't be before the previous move, on 18 Nov."

### Postmark (signature)
An authored SVG component in stamp ink, rotated -12°, with `role="img"` and a label ("Saved 23 DEC, #1"). It comes in three sizes:
- **Row** (38px): a single ring holding the Apply next number only, 18px and smaller from three digits on.
- **Card** (64px) and **panel** (72px): a double ring with SAVED, the day and month, "N° n" and three cancel waves.

When a job is saved, the postmark stamps in once over 260ms, settling from 1.35× scale and 8° of rotation. Reduced motion turns the animation off. The postmark appears only on saved jobs.

### Insight panel
A flat sheet: an 8px radius, a Ruling border, no shadow (the Two Planes Rule holds), and 16 × 18px padding. Every panel carries, in order:
- a **Titillium 17px title**: the metric's label from ADR 0025;
- a **one-line definition** in Meta;
- a **window line** in 12.5px Franking Grey, with its n in Letter Ink 600: "Last 90 days · jobs **255** · as of 23 Dec 2026", or "Since 11 Dec 2026 · …" during the first 90 days;
- the body;
- any caveat (an info icon and Meta text, such as "Italy-based figures reflect our curated list of Italian companies…").

Charted panels have a **Chart | Table** toggle at the top right: the app's segmented control (one tab stop, a radio group to a screen reader), where the chosen segment is Selected Blue. Each panel remembers its own choice.

### Charts
Charts are server-rendered SVG, built from `d3-scale` and `d3-shape` in server components (`features/insights/charts`). None of that code reaches the browser. A small client island has the switch, the tooltip and the keyboard: it gets each week's words as data, and finds a week by its place, because all weeks are equally wide. Each chart is rendered at **five widths (340, 460, 620, 780, 940)**, and a container query on its panel shows the one that fits, because the server cannot measure, and a single viewBox scaled to every width blows text up or down. (2027-01-01: was four, 360 to 1100. These are the widths that our panels have, so the text stays near its size.) Marks follow the `dataviz` spec:
- bars and columns are at most 24px thick, with a 4px rounded data end, a square baseline and a 2px surface gap;
- lines are 2px with round joins, and end dots are 8px with a 2px surface ring;
- a single series gets a 10% area wash, and a two-series chart gets direct end labels;
- hairline grids, and one y-axis only.

**Form per metric:**
- **Most requested skills:** the skill bar table (below).
- **New jobs:** weekly columns, slot 1, one column per whole ISO week, with a "4-week average" figure in the window line. The week that isn't over has no column: it would look like a fall.
- **Remote and Italy share:** two large figures (Remote, Open to Italy) over a two-line chart of their weekly share (slots 1 and 2, y fixed 0–100%), with direct end labels. The legend appears only on the narrow renders, which drop the end labels.
- **Salary range:** one row per salary market (Based in Italy, Remote, open to Italy) on a shared € axis. Each row shows its name, "salaries stated: n" and "36% of 114 jobs state one" (2027-01-01: one share for each market, was one below the chart), a 10px slot-1 band from p25 to p75, a 2.5px Letter Ink median tick with the median above it in bold, and p25 and p75 in small text at the band ends. A market with fewer than 30 salaries shows the thin-sample mark in place of its band, and the axis starts at 0. Below the chart sits the curated-list caveat. Every value is printed, so the chart has no tooltip and no tab stop; a screen reader hears each row as a sentence. Its table has the two markets as columns and the figures as rows, so it fits a 320px phone without scrolling sideways. Salary ignores the Remote/Italy toggles and always shows both markets.
- **Seniority mix:** the tall segmented bar (28px, 4px corners, 2px gaps). It uses the ordinal ink steps Junior → Lead / staff, then "Not stated" dashed. Shares are printed inside each block when they fit, and the legend sits below in block order.
- **Days until the employer closed it:** a single figure ("27 days") with "employer closes: n". It is not a chart.
- **Skill trend:** a one-series line with a wash, in the expanded skill row.
- **Top roles by demand** (role 0): a bar table of jobs per role, where each role name is a button that switches the role picker.

**Hover and keyboard:**
- **Hover:** line and column charts get a per-week hit column with a crosshair hairline, and seniority segments get their own hit targets. The tooltip leads with the value in bold, followed by the label, and keys each series with a short line stroke.
- **Keyboard:** each chart is one tab stop (`role="group"`, with an accessible name that explains the keys). ← → Home End move between weeks or segments and show the same tooltip, and Escape hides it.
- **Tooltips never gate:** every value is in the table view.

**Marks on the time axis:**
- **Source outage:** a whole-week `outage-wash` band behind the marks, plus a note under the chart: "Shaded weeks: a source was unavailable: Himalayas (w/c 16 Nov)". The tooltip adds "source outage".
- **Method change:** a 1.5px dashed Franking Grey reference line labelled "Method changed 5 Oct". It is drawn **only on charts of the metric whose version changed**, and a note under the chart repeats it and says not to compare across it. Late in the span, the label sits left of the line.
- **Thin points:** a gap in the line or the columns, never interpolated, with a short dotted baseline segment, and one note under the chart. The tooltip and the table give the reason: too few jobs, no data, or outside the top 50.

### Thin-sample mark
Below a threshold, `core/insights` returns `{ status: 'insufficient', n }` and the page shows the mark in place of the value. The mark is a **dashed empty slot** (a 1.5px dashed Franking Grey border with a 3px radius: 26×14px inline, 44×26px in place of a large figure, 18×11px in table cells) followed by "n = 18, too few to show" (IT "n = 18, troppo pochi per mostrarlo") in 600 Franking Grey. The value itself never leaves `core`. Inside an SVG, the same mark is a dashed rect followed by the text. Screen readers hear the n and the reason. This follows the system's vocabulary: dashed means not established.

### Skill bar table
A semantic `<table>`, flat on its panel. Its columns are:
- **rank:** Franking Grey, right-aligned;
- **skill:** a disclosure button holding the chevron and the skill;
- **asked in:** a bar plus a bold % in a 3em column;
- **required %:** right-aligned;
- **Δ vs 90 days ago:** an ink arrow and signed points, "–" until 90 days of history, with the header reading "Δ from 11 Mar".

**The bar** shows the **share of jobs asking for the skill**. Its length is the share, and it is split into asked as required (`bar-required`) and asked, not required (`bar-other`). When the required share is thin, the bar is drawn unsplit with a dashed edge. A required share of 0% has no dark part and no gap. A key row above the table names the three treatments. Rows stay **ranked by weighted demand** (ADR 0020), which is also market-fit's order, so a general skill can sit below a more narrowly asked one. The definition line says so.

**While no job of the pool says what it requires** (until the AI extraction, issue #13), the required column and the key are left out and the bars are plain `chart-1`. One Meta line with an info icon, under the table, gives the reason. A column of "too few to show" would say the same thing fifty times (2026-12-31).

**Skill names:** when the role is the active CV's target role, the names use Search's chips:
- ✓ ok: on your CV;
- ✗ gap: missing, within the top 30 that market-fit counts;
- dashed opt: missing, ranks 31–50.

Until issue #13 a gap has the dashed grey chip too, as on Search: vermilion is for a missing *required* skill. The market-fit card's gaps are the same chips, each with its share, "Docker · 48%" (2026-12-31).

After rank 30, a full-width Hover Wash row reads "Market fit counts the skills above this line". For any other role, names are plain 600 text.

**Expanded row:** Enter or a click on the skill's button (`aria-expanded`, `aria-controls`) opens one full-width row at a time on Hover Wash. The open skill is in the page's address, and the server draws only that one. It shows:
- the trend label and "Δ vs 90 days ago · Asked as required: 73% (n = 136)";
- its own Chart | Table toggle;
- the skill-trend line over the selected span;
- the outage and method notes;
- a small secondary "See jobs asking for React" button, which opens Search with the skill as the query.

### Insights states
- **Cold start** (under 30 days of history):
  - the snapshot panels work from day one, labelled "Since 11 Dec 2026";
  - each trend body is replaced by a dashed-border note with a clock icon: "Trends start on 10 Jan 2027 · They need 30 days of history. The snapshot below already works.";
  - the span control is hidden.
- **Warming up** (30–89 days): trends show from the launch week. The Δ column header reads "Δ from 11 Mar", and its cells read "–".
- **Empty role pool** (pool below 30 for the role and scope): the page replaces every panel with one empty sheet. It shows:
  - a large thin-sample mark;
  - a heading, for example "Only 22 mobile developer jobs remote and open to Italy";
  - a line explaining the minimum of 30;
  - secondary buttons that widen the search: "Show every location", "Remote only", "All tech roles". A scope gets its button only when it has enough jobs for the role; "All tech roles" is always there (2026-12-31).

  The salary panel still shows beneath, because salary markets don't depend on scope.
- **No complete day yet:** one empty sheet, "No numbers yet", which says when they are worked out (2026-12-31).
- **Stale day:** "as of" always names the latest completed `market_day`. Nothing else changes on the page.

### No-CV states
When a user has no CV, or none is active, every surface still works. Match vocabulary steps back, because nothing can be "missing" against no CV (ADR 0026). Drawn in the CV builder prototype (round 4) and confirmed as written.
- **Rail CV select:** "No CV yet" (IT "Nessun CV"), a link that opens the New CV dialog (2026-12-28, was a select with one item). With CVs but none active, it reads "Choose a CV".
- **CVs but none active:** every page that scores against the CV shows one flat line under its title: "You have CVs, but none is active. Pick one to score jobs against." with a link to CVs. The detail panel's link reads "Choose a CV" instead of "Add a CV…".
- **Search:** the Match column stays in place and shows "—" in Franking Grey, with the tooltip "Add a CV to see your match". The default sort becomes newest, and the "best match" header is disabled with that reason. Chips **drop the ✓/✗ states** and show importance only: required skills get a solid 1px Ink outline, the others the usual dashed Ruling border. No vermilion appears anywhere. The legend reads "Required · Preferred or unspecified · Without a CV, skills show what each job asks for, not what you have." Until issue #13 it is one line that links to the way out: "Add a CV to see your match. Until then, skills show what each job asks for, not what you have." It also gives a phone, which has no tooltips, the reason (2026-12-28).
- **An active CV without skills** counts as no CV on Search, with "Add skills to see your match" and a link to that CV (2026-12-28).
- **Detail panel:** no match figure and no meter. In their place, one line: "Add a CV to see how you match", linking to CVs.
- **Apply next:** manual ordering works. "Re-sort by match" is disabled and gives the reason. The per-row match reason line is hidden.
- **Market insights:** the role defaults to role 0. No ✓/✗ column and no market-fit card. One Meta line under the headline: "Add a CV with a target role to see your coverage".
- **A CV with no target role:** the CV page's market-fit card is replaced by "Pick a target role to see how your CV fits the market", with the role picker inline.

### Paper editor
The CV page as the editing surface. What prints is what you edit; everything that won't print is visibly not paper.
- **Page:** the template's page on a white sheet with a Ruling border, at 780px. It sits in the main column with its own colours (Near Black text on white in both themes, because it is the document).
- **Inline fields:** borderless text areas sized to their content, in the template's own type and at least 24px high. The box around each holds the same text, unseen, so they grow in every browser (2026-12-31, was `field-sizing: content` with a fallback). A field of one line takes no line break. Hover shows a Ruling border on Hover Wash, and focus shows the 2px ink ring. An empty field shows its label as placeholder text in Franking Grey (2026-12-31, was `#8A93A6`, which has only 3:1 on white). A field with a completeness warning gets a dashed `#8A93A6` border.
- **Entries:** an entry is a block with a transparent border. Hover shows Faint Ruling; selection draws a 1px ink border on `#FAFBFE` and opens the tray. The dates are a button with a dashed border on hover or selection, and pressing it selects the entry and focuses Start. One entry is selected at a time on the whole page, and the links count as one (2026-12-31).
- **Add rows:** "+ Add experience" and the other sections' add rows are full-width dashed rows that are always visible. The first field of a new entry takes focus.
- **Links** end the contact line, each as its label, or as its address without `https://` when it has none. Each is a button like the dates, and "+ Add link" is a small dashed one after them. Pressing one opens a tray under the line with all the links: label, web address and remove, which has Undo (2026-12-31).
- **Web addresses** of projects and certifications print under the title, also without `https://`. They are typed in the tray (2026-12-31).
- **Privacy line:** 11px Franking Grey at the end of the page, switched on and off in CV settings (2026-12-31).
- **Placeholders that never print:** an empty description, "Add highlight" and empty sections render only in the editor. The thumbnail, the proof sheet and the PDF use the static render.

### Entry tray
Non-printing controls under the selected entry, on the airmail ground with a Ruling top border, set in the UI font.
- **Header row:** entry controls (↑ ↓, Remove, Sort by date), the note "Not printed as shown: dates and skills reach the page as above", and "Improve this entry with AI" with its disclosure at the right. The profile has the same tray, holding only "Improve headline and profile with AI". Built with [#24](https://github.com/AdrianPaval/jobdash/issues/24) without the part for AI. "Add highlight" is in this row too, and the note is at the bottom: "This box isn’t printed. What you fill in here shows on the page above." (2026-12-31). The skills of a job or a project print in its "Tech:" line. While that is off, the note ends with ", except for the skills: their “Tech:” line is off in CV settings." (2027-01-01).
- **Fields:** Start and End (`YYYY-MM` or `YYYY`), "I still work here" ("This project is ongoing", "I still study here"), location and URL where the section has them, and "Skills used here": tag chips (ok chips with ×) plus a skill picker, with a "7 of 15" counter. In the picker, the CV's own skills are marked "on this CV" and those of the entry "added here". Languages aren't offered. A new skill goes onto the CV too, and a line under the field says so. With 80 skills on the CV, only those can be added (2027-01-01). The location is typed here and shows on the page as text. `2022-3` and `03/2022` are read as `2022-03` (2026-12-31).
- **Dates that aren't right:** half a date, an end before the start, a start in the future, or no end without "I still work here". The page and the save keep the last right dates, and the rest of the job is saved. Once the field is left, the line under the dates says what is wrong and the bar says "A date or a web address isn’t right yet, so it isn’t saved." It counts as unsaved when the page is left (2026-12-31).
- **A certification** has one date, "Issued", and no "I still work here" (2026-12-31).
- **A web address** may be typed without `https://`, which is added when it is saved. Half an address waits as a wrong date does (2026-12-31).
- **Highlights:** Enter adds one under this one, and Backspace in an empty one removes it. Empty ones aren't saved (2026-12-31).
- **Pressing on another entry** selects it when the button comes up again, because the tray that closes moves what is under it (2026-12-31).
- **Entry controls:** reorder arrows are 32×28px; Alt+↑/↓ also moves the focused entry. After a move, focus stays on the arrow and a live region says "Moved to position 2 of 3." After Remove, a toast offers Undo, and focus goes to the next entry, to the one before it if it was the last, or to the Add row if none is left. Undo puts the job back in its place and keeps what was typed meanwhile (2026-12-31).

### Save status and field status line
- **Autosave:** no Save button. Edits save after 700ms of quiet; accepting an AI suggestion saves at once. The status reads "Changes save by themselves." until the first edit, then "Saving…" and "Saved 18:40", or, on failure, "Not saved, retrying…" in Letter Ink at weight 600 until a retry succeeds. What the server refuses says why ("Not saved. …") and goes again with the next edit (2026-12-28). Leaving the form saves at once. Leaving the page is guarded while a save is pending or failed: a link in the app first waits for the save, so the next page never shows matches of an older CV (2026-12-28). Only a problem is read out by a screen reader, because a message after every change would be noise.
- **Half an email address:** the server would refuse it, and with it everything saved beside it. So it waits, the rest is saved, the field gets a dashed ink outline and the bar says "The email address isn't complete, so it isn't saved yet." once the field is left. It counts as unsaved when the page is left (2026-12-31).
- **The bar keeps its height** when a message comes or goes, so that the page doesn't move under the mouse. It holds two lines (2026-12-31).
- **Field status line:** in the bar, for the focused field: its label, then the counter from 80% of its Zod limit ("1,140 of 1,200"; weight 700 at the limit), then its warning.
- **Things to check:** "N things to check" is a ghost button that moves focus to the next warning field, selecting its entry if needed, and after the last one to the first. Warnings never block saving or export. The warning takes the place of the field's label in the bar ("Add a start date."), so the bar keeps to two lines. Without anything to check, and on a phone, the button is absent (2027-01-01).

### Skill picker
A combobox (`aria-activedescendant`) over EN and IT labels and aliases, so "accessibilit" finds Accessibility / Accessibilità.
- **Input:** the search-style field with a leading search icon: "Type a skill, e.g. React or accessibilità".
- **Options:** a flat bordered listbox. Each row shows the label in the CV's language (weight 700), the other language's label in Franking Grey, and at the right either the demand in the target role's market or "on this CV". Arrow keys move, Enter adds and keeps focus in the input, Escape closes.
- **Demand** reads "in 60% of jobs". It is there only when the target role has enough jobs in the scope, and only for its 50 most requested skills. Otherwise the right side is empty, unless the skill is "on this CV".
- **Phone:** options and the input are at least 40px high, and the listbox stays above the on-screen keyboard. For that the field moves to the top of the screen, and the page ends in 60% of a screen of empty space. Held sideways, a phone is as wide as a tablet, so what is made for a phone also applies below 480px of height (the `phone` variant, 2026-12-28).
- **No match:** one line, "No skill called '…'. Skills come from a fixed list so they can be matched to jobs."

### Skill rows (plane)
Skills are ordered by demand in the target role's market, then alphabetically. Spoken languages sit in their own Languages block.
- **Row line 1:** the ok chip, the "retired" mark for a retired skill (11px, dashed Franking Grey), the demand cell (a 60px bar plus "71%", plus "top 30" when in the role's top 30), and the remove button. Removing a skill also strips its entry tags, and the button's name and tooltip say so: "It also goes from 2 entries." (2027-01-01).
- **Row line 2:** "used in 3 roles, 1 project" (or "not tagged on any entry"), with the years suggestion at the right. The years input (0–40) with "y" is on line 1, before the remove button (2027-01-01). Languages have no second line, nor does a CV whose text can't be read.
- **Years suggestion:** when years is empty, a dashed button reads "Suggest 4 y · from 2 roles" and fills it in one press. The focus goes to the input. When years is set and differs from the dates, a quiet "Your dates say 8 y" appears only while that row has focus.
- **Languages:** the label, a CEFR Select (A1–C2, Native), demand and remove.
- **By phase:** in P1 a row has the chip, the years input and remove, in alphabetical order. The demand cell and demand order came with issue #20 (2026-12-31): a skill below the 50 most requested shows "–", and without a figure there is no cell and the order is alphabetical. "used in …" and the years suggestion came with issue #25 (2027-01-01).
- **Phone:** the years input, the level Select and remove are 40px high. With a demand cell, the name has a line of its own and the rest goes below it.
- **AI:** "Suggest skills from my experience" under the count ("17 of 80"), with its disclosure.

### CV templates
Two templates, set per CV in CV settings, with the same options. The PDF and the editor page share the template's type and spacing.
- **Letter** (default): name and section headings in Source Serif 4 (the name 32px bold), body in Source Sans 3 at 14px. A thin ink rule under the header and Ruling rules under headings. Contacts on one line with middle dots. Section order: Profile, Experience, Projects, Education, Certifications, Skills, Languages, then the privacy line.
- **Compact:** all Source Sans 3 at 13px. A two-sided header band (name and headline left, contacts right-aligned) over a 2px ink rule. Uppercase 11.5px headings with a 1.5px ink underline (never yellow). Skills and languages near the top, grouped (languages, frameworks, tools, practices, cloud and data, other); Education and Certifications side by side, or one above the other on a page narrower than 576px. In the editor each heading shows even when its section is empty, and the contacts and links stand below each other at the right (2027-01-01).
- **Options:** a "Tech:" line under each job and project listing its tags (on by default), and years next to skills ("React · 4 y", off by default). Printed skills are ordered by demand, then years, then label. The demand is that of the target role in the scope the user looks at, as in the skill rows; without enough jobs, the order is years, then label. With years on, a comma goes between the skills, because the dot stands inside them. Under a year reads "under 1 y". The tags of a job or a project keep the order they were added in. Both options, like the template, are in CV settings and also change the page to read on a phone, which has one look for both templates (2027-01-01, [#26](https://github.com/AdrianPaval/jobdash/issues/26)).
- **Language:** headings, "present", dates, the "Tech:" word, years and the privacy sentence follow the CV's language, not the UI's.

### PDF proof sheet
Export opens the proof sheet: the exact PDF from `@react-pdf/renderer`, because the editor page is only a close approximation.
- **Header:** "Export PDF", the template and language, Download PDF (Ink, never yellow) and ×.
- **Under the header:** the file name in a monospace tag (`Alex-Rossi-CV-IT.pdf`: the full name with accents dropped, else the CV name, then `-CV-<LANG>.pdf`) and "This is the exact PDF. The editor page is a close approximation."
- **First export:** "Preparing PDF…" with a 26px spinner and "The first time, we load the fonts. After that it's instant." Download is disabled until it's ready.
- **Completeness check:** asked once per CV, at the top of the sheet: "Before you send it: 1 thing to check", the list, "We only ask once for this CV.", then Fix it (closes and focuses the field) and Export anyway. Download waits for the answer. Only Export anyway counts as one. A phone has no Fix it, because its page has no fields.
- **Then:** the pages on the airmail ground. Download shows the toast "Downloaded 'Alex-Rossi-CV-IT.pdf'." and returns focus to Export PDF.
- **Number of pages:** beside the file name, once it is ready.
- **When it fails:** "The PDF couldn't be made. Check your connection and try again." with Try again. If only the preview fails: "Your browser can't show the PDF here, but it's ready to download."
- **On a phone:** the whole screen, with Download PDF across the full width under the title. Built with [#26](https://github.com/AdrianPaval/jobdash/issues/26) (2027-01-01).
- **The PDF itself:** as the page, with two differences. Empty sections are absent, and an entry's words are never cut in its title. The email and the web addresses can be pressed.

### CV dialogs
Flat 460px dialogs (Ruling border, no shadow) over the scrim. Focus starts in the first field and returns to the trigger.
- **New CV:** name ("Leave it empty to use the role and language"), CV language as radios with "The language you write the CV in: headings, dates and skill names follow it.", target role (Select with "No target role" and the "Not listed? Pick the closest family." help), then Cancel and Create CV (Ink). A role fills the empty headline; the first CV becomes active, with a toast.
- **Duplicate:** name ("<source> (copy)"), target role, language, then Cancel and Duplicate. The clone opens, is not active, and its toast offers "Make active". Under the title: "A full copy of its own. Changing one never changes the other." An empty name becomes the suggested one. In the editor, what is still unsaved is saved first; if that fails, nothing is copied and the dialog says so (2027-01-02, [#27](https://github.com/AdrianPaval/jobdash/issues/27)).
- **Delete:** an alertdialog naming the CV. Deleting the active CV names the new active one in the toast.

### Translate notice
For a cross-language clone, until its first text edit or dismissal: a dashed Franking Grey sheet (8px radius) at the top of the editor, under the header and above the bar ("K1 · Banner"). A languages icon, "Text copied from 'Frontend · EN (demo)'. Translate it into Italian.", "Translate with AI" and its disclosure under it, and a dismiss ×. It waits for a change of the words themselves: settings, skills, tags and the consent line leave it there. A dismissal is kept on every device. It also goes when the original is deleted, or when both CVs are in one language (2027-01-02, [#27](https://github.com/AdrianPaval/jobdash/issues/27)). "Translate with AI" comes with [#38](https://github.com/AdrianPaval/jobdash/issues/38). While a translation has open sections, the notice reads "Translation: 3 sections left to review" with Continue.

### AI panel
Decided with the rest of the AI pieces in [Prototype the AI features UI](docs/planning/issues/31-prototype-ai-features-ui.md) on 2026-12-24. One flat sheet (Ruling border, 8px radius) that every AI result uses, wherever it opens.
- **Entry point:** a small secondary button with the sparkle icon, never yellow or Ink, and the **disclosure** as a Meta line under it: "Sends this entry to Claude (Anthropic, US) · Privacy". With saved results it reads "3 suggestions to review" and reopens them for free.
- **Header:** the title, the counts ("2 to review · 1 accepted"), the provider chip and ×.
- **Footer:** the attribution ("Claude Sonnet 5.6 · 18:40"), Regenerate and the disclosure. Above it, when needed, the withheld line in Meta with an eye icon.
- **Provider chip:** a 26px bordered button ("Claude ▾") opening a flat popover: two radios, "AI today: 55% left", "Resets at 01:00" and a note that it applies from the next request. A share, never dollars, never a bar.
- **First-use notice:** in the panel itself, before any request: three plain lines, the disclosure, "Got it" (Ink; it starts the request) and Cancel.
- **Loading:** a spinner and one line ("Reading this entry…"). No percentage.
- **Caps and failures:** one weight-600 line with an info icon and ADR 0027's copy. "Try again" and "Use OpenAI for this request" appear only when they can help. No vermilion.

### Suggestion card
- **Layout:** what it does in Label ("Rewrite highlight 1"), the change, the reason in Meta; Accept (secondary, check) and Dismiss (ghost) at the right, or under the text when the panel is narrow. All suggestions are stacked ("A · Stack"); there is no "accept all".
- **Diff, in ink only:** removed words struck through in Franking Grey, added words at weight 600 on Selected Blue. When under 60% of the words survive in order, the old line is struck whole above the new one. Screen readers get "Now: … Suggested: …" instead.
- **On the page:** hovering or focusing a card outlines its line with a dashed ink border.
- **Receipt ("U2"):** an answered card shrinks to "✓ Accepted · Rewrite highlight 1 · Undo", undoable in any order until the panel closes. "edited since" replaces Undo after a hand edit.
- **Changed line:** "You changed this line, so the suggestion no longer fits.", with Dismiss only.

### Suggested skills
In the plane, one row per skill: the name, its demand, the quote it rests on, and Add, or Tag when the skill is already on the CV. A Meta line lists mentions outside our skill list and says years are set by hand afterwards.

### Tailor for a job
- **Copy dialog:** a 460px CV dialog: the job, what stays unchanged, the copy's name, the disclosure, Cancel and "Create copy and tailor" (Ink). In the editor, the same dialog lists the saved jobs as radios instead.
- **Suggestions ("J1 · All in the plane"):** an AI panel titled "Suggestions for Brightwave" at the top of the plane, cards grouped by entry. The entry's name is a link that scrolls to it. Below 1024px the panel sits above the page. While more arrive, the last line reads "More on the way…".
- **"Asked for, not on your CV":** under the cards, the usual gap and optional chips with "required" or "preferred", and one line saying we don't suggest text for them.
- **At the CV cap:** the job panel explains under the button and offers "Tailor the active CV instead" with its warning.

### Translation review
"T1 · Proposed page". The CV page shows the translation, read-only, and the plane becomes the Translation panel: progress ("Sections answered: 1 of 4"), a link per section with its state, the notes, "Finish later" or "Back to editing", Regenerate.
- **Section bar:** on the page above each section, on Hover Wash with a Ruling border: the name, "Show original", then Accept section (Ink) and Keep original, or the receipt. It keeps its size when the page is scaled down.
- **Lines:** translated text on Selected Blue until answered; text still being translated in Franking Grey; a line left in the source language gets a 1.5px dashed ink outline and its reason. "Show original" puts the source under each line in 13px Franking Grey.
- **<1024px:** the panel sits above the page.

### Market review
"M2 · Inside the card". "Review my CV against the market" sits under the market-fit figure. The review opens there as an AI panel: the verdict, "Strengths" (ok chips), "On your CV, but not shown" (dashed chips), each with one line of advice and "Show on page". Advice on gaps goes under that skill's row in "Missing from this CV", marked with the sparkle, and doesn't repeat the row's figure. There is nothing to accept. Hidden without a target role or with too few jobs.

### CV import
- **Unfinished imports ("L1 · Own group"):** a sheet above the CVs, gone when empty. Its header holds "3 of 3 import files stored"; each row has the file name, a status tag (dashed while reading, waiting or not started; ink border when it needs the user), one action and Remove.
- **Import page:** its own page, one 640px sheet per state: the file button, limits and disclosure; the guest note with "Try a sample CV"; then reading, waiting, a question, or a failure. A refused file is explained at the button.
- **Remove and Discard:** an alertdialog that names the file and says it is deleted straight away.
- **Import review ("R1 · Page and checklist"):** the draft as the finished page, with doubtful fields outlined in dashed ink and numbered. The plane holds the same numbers as editable fields, "Changed to fit", name and language, then the skills, with Create CV (Ink) and Discard always in view at its foot. Skills start unticked, with no "tick all". Only flagged fields can be edited. Leaving with changes asks first.
- **Phone:** the whole import works. The checklist comes first, the page under it, and Create CV and Discard are fixed above the tab bar.

### Needs repair
A CV whose saved content still fails validation after upgrading ("R2 · Readable list"):
- **Tag:** "Needs repair" (an alert icon, Letter Ink 1px border) on the list row and the page header. The list thumbnail is a plain tinted page with the same words, and Duplicate is disabled with the reason in its tooltip.
- **Page:** no editor. Header actions: Copy all text, Download data (JSON) and Delete. A dashed notice: "This CV can't open in the editor. Part of its saved data doesn't fit the current format, so we're showing it exactly as saved, read-only. Nothing has been lost, and we've been told about it.", with a Meta line "Export and Duplicate come back once the CV is repaired. This CV's skills still work for matching." It goes on with "and you can change them here": CV settings and skills stay beside it, to edit (2027-01-01).
- **Saved data:** a sheet of labelled fields by section (a 150px label column), empty values as "—". The field that fails is outlined with a 1.5px dashed ink border, with its reason beneath ("not a month or a year (expected like 2021-04 or 2021)"). No vermilion: nothing is missing, it just doesn't fit. What has no field of its own, such as a list that is gone, is said in the notice: "What doesn't fit: Project. Nothing is saved here." (2027-01-01).

### Toasts and limit lines
- **Toast:** a flat sheet at the bottom centre (Ruling border, 8px radius), `role="status"`, with up to one action link (Undo, Make active) and a dismiss ×.
- **Cap line:** at the cap, New CV and Duplicate stay enabled; pressing them shows a flat info line under the header, and scrolls to it: "You can keep up to 5 CVs in the demo. Delete one to add another." (20 for members, 50 for the owner, without "in the demo").

### Supporting marks
- **Demo label:** a 12px, weight-600 tag with a dashed Franking Grey border, placed on the scope line. Its wording depends on the environment (ADR 0023): a production guest's sandbox reads "Sandbox · demo CV, real jobs" (IT "Sandbox · CV dimostrativo, annunci reali"); preview reads "Demo data: sample jobs, not real postings". Demo and sandbox accounts must always show it; members and the owner never do in production.
- **Welcome note:** a flat, dismissible sheet (Ruling border, no shadow, no motion) at most 720px wide, at the top of Search on a guest's first visit, with four lines of plain copy, a small secondary "Dismiss" and links to Data sources and Account (ADR 0023). "How scoring works" joins them with the About page. If the demo data never arrived, the same sheet says so, with an Ink "Load demo data".
- **Account page:** sheets of at most 720px under each other: who is signed in (email, role, what it is for, Sign out), for the owner the invites (how many are active, a secondary button to make one, a link to the users), for a guest the sandbox, the job sources (a secondary button to see them, and for the owner a link to manage them), how they sign in (password, GitHub, 2FA), their data (download, delete), and last the language and the theme (System, Light, Dark, with icons from 360px).
- **Forms on the Account page:** each stands behind a secondary button and opens in its place, in a Ruling-bordered box of at most 420px, with the focus on its first field and a small Cancel. Deleting the account asks for its email instead of a dialog.
- **Sandbox sheet (Account page):** one sheet of the same width: whose data this is, the date it is deleted, that it can be downloaded or deleted now, and a secondary "Reset sandbox" that asks first, in the dialog used for deleting a user.
- **"new" tag:** an 11px, weight-700 Match Green tag with a Green Rule border, for jobs first seen in the last 24 hours, except those a source already had when we first read it (2026-12-27, was "posted today": the daily run is at 04:17 in Rome, so almost no job would have had it).
- **Stale notice:** a flat Meta line on a sheet above the list, naming the sources without a good run for 48 hours. A source that never had one isn't named.
- **No result:** the empty state, with "Clear the search" and "Look everywhere" as secondary buttons.

### Accessibility
- **Standard:** WCAG 2.2 AA.
- **Focus:** a visible 2px focus ring offset by 2px, ink blue in light and yellow in dark. On an ink surface (the rail, the phone's top bar) the light ring is white, because ink blue disappears there.
- **Targets:** at least 24px.
- **Match states:** never colour alone. Each state has an icon, a border style and screen-reader-only text.
- **Keyboard:** ↑ ↓ Home End move between rows. Enter or Space opens a job. Escape closes the sheet and returns focus. "/" jumps to search. In the CV editor, Alt+↑/↓ moves the focused entry, and the reorder arrows keep focus.
- **AI results:** starting a request moves focus to the panel's heading; results arriving never move focus or scroll. A polite live region announces the start, then once the end ("3 suggestions ready. 1 withheld."), never each streamed item. After an answer, focus goes to the next open suggestion, then to the heading. Closing returns it to the entry point.
- **Focus after change:** a new entry focuses its first field; a removed entry hands focus to the next entry or the Add row; a dialog or sheet returns focus to its trigger.
- **Applications:** opening one focuses its title, and going back focuses its row's link. After a move, focus goes to the new likely next state.
- **Reduced motion:** disables the stamp-in and the 220ms sheet slide.

## Do's and Don'ts

### Do:
- **Do** keep a solid Postal Yellow fill on the next action only: the Apply next count, the Save button and the "next" tag.
- **Do** show every match state with an icon or border style as well as colour (check, then X with a 1.5px border, then dashed), plus screen-reader-only state text.
- **Do** make the meter exactly as long as the job's required-skill list, and label the cell "NN%, a of b required skills".
- **Do** set every number in tabular figures, and set large numbers in Titillium Web.
- **Do** restyle shadcn/ui components with these tokens before shipping them.
- **Do** label demo data on every sandbox or demo account.
- **Do** carry the postmark across surfaces only for saved jobs (row, panel, Apply next list).
- **Do** design every string at Italian length.
- **Do** give every chart a table view, direct labels or a legend, and a keyboard path. Every insight panel shows its definition, window, n and "as of".
- **Do** show "n = 12, too few to show" with the dashed slot wherever a reader-side threshold fails, and leave gaps in trend lines.
- **Do** assign chart slots in order and keep them bound to the entity (Remote = slot 1, Open to Italy = slot 2).
- **Do** keep the CV page honest: what sits on the white page prints; trays, add rows, placeholders and notices use the UI font and the airmail ground, or a dashed border.
- **Do** show the exact PDF before download, and say once that the editor page is an approximation.
- **Do** name the provider next to every button that sends CV text, and keep calculated figures distinguishable from AI advice.
- **Do** keep buttons enabled at a cap and explain on press, rather than disabling them without a reason.

### Don't:
- **Don't** cast a shadow from anything except the detail panel or its sheet.
- **Don't** use yellow for decoration, emphasis, warnings or brand moments.
- **Don't** use Vermilion for anything except a missing required skill.
- **Don't** ship the grey-table-plus-blue-accent template look, percentage progress bars, gradients, glows, illustrations, emoji or gamified flourishes.
- **Don't** load fonts from Google Fonts at runtime. Self-host them through `next/font`.
- **Don't** animate anything other than the postmark stamp-in and the sheet slide, and stop both under reduced motion.
- **Don't** put yellow, vermilion, green or status colours in a chart, and don't colour a Δ by direction. Green and vermilion in insights appear only as Search's ✓/✗ chips.
- **Don't** use more than three categorical chart slots, two y-axes, or a value printed on every point.
- **Don't** draw a method-change line on a chart whose metric did not change.
- **Don't** use yellow on the CV pages: Export, Download, Create CV and New CV are Ink or secondary. The CV builder has no "next action".
- **Don't** use vermilion for CV warnings, "needs repair" or unfilled fields. Vermilion stays for a missing required skill (the market-fit gap list included).
- **Don't** offer CV editing below 768px, except correcting flagged fields in the import review.
- **Don't** use green or vermilion in a diff, or yellow on any AI button. Diffs are ink, a grey strike and Selected Blue.
- **Don't** move focus or scroll when an AI result arrives.
- **Don't** put a stamp on a sent job. It carries the tracking strip or its last stop; the postmark stays for saved jobs.
- **Don't** colour application states, or mark "Overdue" and "No reply" with yellow or vermilion.
- **Don't** offer Undo when a CV copy has already been deleted ("Change the CV sent", "Not sent after all").

## Known follow-ups

None of these block the production build.
- On phone, Apply next rows wrap their metadata to two or three lines.
- At 1024px in Italian, the plane's language rows overflow by about 30px (found in the AI features prototype; from the CV builder). Let the CEFR Select shrink or wrap.
- The Apply next nav item's accessible name must be "Apply next, 5" and match its visible text (WCAG 2.5.3). Built on 2026-12-28 as one screen-reader-only text beside the label and the badge, which are both `aria-hidden`: in a flex row browsers put a space before a comma of its own.
- Native date fields follow the browser's language, not the app's. If that looks wrong in Italian, use a shadcn date picker.
- On phone, a quick typo fix in a CV's text needs a tablet or computer (decided in the CV builder prototype). Skills and settings can be edited there. Revisit if real use asks for it.
- Ideas from the review that could raise the ceiling: a registration label, Apply next set as a receipt ledger, and postmark text set along the ring.
