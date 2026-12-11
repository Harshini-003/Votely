# Design system

VOTELY — Every Voice Matters pairs lavender surfaces with indigo actions. Use a quiet, readable ballot interface and a denser workspace for creators and admins.

| Semantic token | Light | Dark |
| --- | --- | --- |
| Canvas | #F5F3FF | #100E1C |
| Surface | #FFFFFF | #1A162A |
| Text | #101828 | #F4F0FF |
| Muted text | #56536B | #BDB4CE |
| Border | #DCD6EF | #493F62 |
| Primary button | #5B36E3 | #C5B5FF |
| Primary button text | #FFFFFF | #211541 |

Brand tokens are Primary #6D4AFF, Lavender #A78BFA and Success #10B981. Interactive foregrounds use theme-specific shades for contrast.

Use Geist for headings and Inter for body text, with system fallbacks and tabular figures for counts. Start with a 16px body and a 4px spacing grid. Use modest elevation and 12–20px rounding for panels. Distinguish success, warning and danger through text and icons as well as color. Validate actual token combinations in both themes.

- Use a desktop sidebar for workspaces and a compact navigation menu on mobile. Public pages prioritize poll discovery, while a focused ballot shows eligibility, closing time, choices, review and receipt.
- Provide reusable buttons, forms, cards, tables, dialogs, notifications and chart frames. Define loading, empty, error, disabled, success and withheld-results states.
- Support dark mode from the operating system with a persistent user override. Use Motion for 150–250ms feedback and short layout transitions. Respect reduced motion and avoid animating critical status changes that require immediate attention.
- Use Lucide icons with labels for ambiguous actions. Use Recharts with direct labels, accessible tables, keyboard-accessible controls and patterns or labels that distinguish series without color.
- Support keyboard navigation, visible focus, focus return after dialogs, responsive reflow, descriptive errors and screen reader announcements. Offer keyboard buttons to reorder ranked choices. Target WCAG 2.2 AA and verify in Phase 12. [W3C WCAG 2.2](https://www.w3.org/TR/WCAG22/)

## Phase 2 interface

The Votely mark combines an affirmative check with framing corners and a small accent point. Use the SVG favicon and wordmark together in navigation. The public layout uses a neutral page background, lavender sections, white or dark panels, and an indigo text accent with a separate dark-mode value. Body copy uses locally hosted Inter and headings use locally hosted Geist.

The public shell includes a sticky navigation bar, mobile disclosure, native ballot dialogs, demo cards, category filters, a responsive analytics grid and a footer. Discovery, auth and dashboard pages share surface, border, focus and button styles. Workspace previews use an adaptable sidebar, native profile disclosure, status cards and data tables.

Motion uses brief opacity and transform transitions for routes, staggered entrances, results, reveals and celebrations. FAQ panels animate height. CSS handles hover, press, modal, theme and disclosure feedback. Reduced-motion preferences suppress decorative motion and reveal content immediately. Sample votes, charts, forms and workspace data are clearly labeled.

| Public interface token | Light | Dark |
| --- | --- | --- |
| Page background | #FAF9FD | #100E1C |
| Tinted section | #F3F0FB | #151126 |
| Accent text | #5737D4 | #C5B5FF |
| Panel border | #E8E3F1 | #413752 |
| Validation error | #A42143 | #FF9CB0 |

## Result and dashboard patterns

Status text accompanies the live results indicator. Counts and a table remain readable without interacting with charts. Motion-aware charts follow reduced-motion settings. Administrative views show loading, error, empty, and persisted-data states. Reports and private invitation actions use the existing button and field styles.
