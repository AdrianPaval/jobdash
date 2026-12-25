Type: prototype
Status: resolved
Assignee: claude (session 2026-12-23, design system)
Blocked by: 10
Map: ../map.md

# Decide the visual design system

## Question

[Prototype the dashboard and job search UX](10-dashboard-search-ux.md) fixed the structure: an app layout with a sidebar, a sortable job table, a detail panel and an "apply next" page. The owner said the visual design can be improved. What should the app look like, as a recruiter-facing portfolio piece?

The answer should cover:
- palette (light, plus dark if wanted), typography and density;
- the components the table, chips, match indicator, toggles and detail panel are built from (e.g. shadcn/ui + Tailwind or similar);
- how the layout adapts to tablet and mobile (the sidebar and detail panel collapse);
- accessibility targets (contrast, keyboard navigation of the table, and colour-independent match states, since the chips currently rely on green and red).

Output: a DESIGN.md plus a restyled prototype of the Variant C layout. Consult the `impeccable` skill.

Prototype (throwaway, primary source): [prototypes/15-visual-design-system/PROTOTYPE-index.html](../prototypes/15-visual-design-system/PROTOTYPE-index.html), with light and dark themes (`?variant=light|dark`). Resize the window to see the breakpoints. It isn't on a git branch because the folder isn't a repo yet. Move it to a `prototype/visual-design-system` branch once the repo exists, never to main.

## Answer

Resolved 2026-12-23. The full system is in [DESIGN.md](../../../DESIGN.md), with tokens in `.impeccable/design.json`. The product context it rests on is in [PRODUCT.md](../../../PRODUCT.md).

How it was decided: the owner set the brief:
- Design for their own daily use first.
- Keep the placeholder name.
- The app is used on desktop, over interview screen-share, on phone, and by recruiters exploring alone.
- It must not look like a generic SaaS template, or be flashy, spreadsheet-like or playful.

They then picked **"Raccomandata"** (Italian registered post) on a decision page over three alternatives:
- "Orario", a railway-timetable direction;
- "Plate Section", a hairline-ruled design-annual direction;
- the plain shadcn default.

An independent review returned *fix* (8 material issues). After the fixes, the re-review returned *ship*.

Decided:
- **World:**
  - Postal ink-blue rail (#17306B) on an airmail-pale ground (#EEF2F7), with white sheets.
  - Titillium Web for titles and big figures, Source Sans 3 for the UI, tabular figures for every number.
  - Lucide line icons.
  - Medium density: rows carry title, company and location, and the skill chips.
- **Colour rules:**
  - Postal yellow (#FFCB05) is reserved for the next action only: the Apply next count, the Save button, the "next" tag.
  - Green and vermilion are only for match state.
  - Exactly two planes, the sheet and the detail panel. Nothing else casts a shadow.
- **Signature, the postmark:** saving a job stamps it with a dated postmark carrying its Apply next N°. It appears only on saved jobs, and Apply next shows it in full. Later, Applications can extend it into a tracking strip (Saved, Sent, In review, Interview, Outcome).
- **Match states never rely on colour alone:**
  - on the CV: green, check icon;
  - missing and required: vermilion, X icon, 1.5px border;
  - missing and preferred: dashed grey.
  - Each chip also carries screen-reader text, and a legend sits under the search box.
  - The match meter has **one segment per required skill**, so it reads "3 of 4", next to a right-aligned %.
- **Themes:** light by default (it reads best over screen-share). Dark follows the system setting, with a manual override saved per user.
- **Components:** Tailwind v4 tokens, and shadcn/ui on Radix restyled to these tokens rather than its defaults. The table is TanStack Table rendered as a semantic `<table>`. Below 1024px the detail panel becomes a Radix Sheet. The postmark is an authored SVG component. Fonts are self-hosted through next/font, which the static CSP requires.
- **Responsive:**
  - ≥1600: all columns.
  - 1280–1599: company and location fold under the title.
  - 1024–1279: 72px icon rail.
  - 768–1023: detail becomes a slide-over sheet.
  - <768: top bar, bottom tab bar, a list of rows, and the detail as a full-screen sheet.
- **Accessibility, WCAG 2.2 AA:**
  - Rows: ↑ ↓ Home End move, Enter opens, Escape closes the sheet and returns focus, `/` focuses search.
  - Sortable headers are buttons with `aria-sort`.
  - Targets are at least 24px, and the focus ring is 2px.
  - Reduced motion turns off the stamp and the sheet slide.
- **Demo data is always labelled** in sandbox and demo accounts.

Knock-on effects:
- **Application tracker** fog: the Applications page inherits the postmark and tracking-strip vocabulary.
- **CV builder UX**, **Market insights** and every later page inherit this world. Charts use the ink, green and vermilion state roles; yellow is never a data series.
- **Final phased ticket breakdown:** the Phase 0 walking skeleton should include the token layer, the restyled shadcn primitives and the font self-hosting, so P1 pages build on them.
- Small follow-ups recorded in DESIGN.md: row-postmark "N°" legibility, phone Apply next row wrapping, and ideas from the review (registration label, Apply next as a receipt ledger).
