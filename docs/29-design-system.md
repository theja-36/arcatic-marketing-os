# 29 — Arcatic design system (v2, "festive doorstep")

Approved 2026-12-01. Replaces v1 ("studio-editorial", beige and violet). Source of truth: `packages/ui/src/tokens.css` (tokens), `packages/ui/src/index.tsx` (primitives), `apps/web/components/art/*` (illustration and motion), `apps/web/components/shell/*` (shell, popover, confirm dialog). Review everything at `/styleguide` (local demo builds only).

## Direction
- **Product.** Arcatic helps small Indian businesses and agencies plan, write, approve and publish their brand's posts, in English and Telugu, and learn what works.
- **Character.** Warm, lively, made by hand.
- **World.** A Telugu neighbourhood shop at festival time: a marigold toran over a blue door, diyas on the steps, a rice-flour muggu on the ground. By day warm paper; at night (dark theme) the same street with the lamps lit.
- **Moments.** Illustrations on the doorstep hero (Home, sign-in), every empty state, and the muggu progress line; everything else is quiet chrome.
- **Signature.** The muggu: dots with one line looping round them. Logo mark, loader (`MugguLoader`), progress (`MugguTrack`), the line that draws itself.

## Tokens
| Group | Tokens |
|---|---|
| Surfaces | `--bg` (page), `--surface` (cards), `--surface-2` (hover, raised rows, inputs' disabled), `--surface-3` (tracks), `--sidebar` |
| Text | `--text` (primary), `--text-muted` (secondary), `--text-subtle` (meta and captions only) |
| Lines | `--border` (hairlines), `--border-strong` (controls) |
| Action | `--accent` saffron-vermilion fills; `--accent-ink` for accent **text** and links (better contrast); `--accent-soft` tinted fills; `--accent-fg` text on accent |
| Status | `--success`, `--warning`, `--danger`, `--info` (always with a dot or icon + text) |
| Art only | `--art-*` (marigold, leaf, door indigo, clay, wall…); they switch to night colours in dark mode |
| Shape and motion | radius 10 (controls) · 14 · 16 (cards) · 20 (dialogs); `--ease` = `cubic-bezier(.22,1,.36,1)`, `--dur` 160ms |
| Type | `--font-sans` Figtree (interface) · `--font-display` Bricolage Grotesque (titles, figures) · Anek Telugu for Telugu in both |

## Primitives (`@arcatic/ui`)
`Button` (primary · secondary · soft · ghost · danger; sizes sm 32 · md 40 · lg 48) and `buttonClass(variant, size)` for links that look like buttons · `Card` (`interactive` for clickable cards) and `CardHeader` (title, description, action) · `Input`, `Select`, `Textarea`, `Label`, `Field` (label + control + hint/error); raw controls use the `field` class (`field h-10`, `field field-sm`) · `Segmented` (view switchers) · `Badge` (neutral · accent · success · warning · danger · info) · `Skeleton` · `Kbd` · `Avatar` · `PageHeader` (eyebrow, title, description, actions, art) · `Metric` (with `sample`) · `EmptyState` (art, title, body, action; `compact` inside cards) · `ProgressBar`.
Web-only: `Spot name=…` illustrations (kites, notebook, signboard, calendar, stamp, chai, plant, photos, tiffin, palette, clapper, folders, speaker, magnifier, tincans, kettle, hundi, chappals, key, ledger, lamps, door, map, kite-tree, kite-loose, cat, parrot, bell) · `DoorstepScene` · `MugguLoader`, `PageLoading`, `MugguTrack`, `MugguMark`, `Wordmark` · `celebrate()` · `confirmAction()` · `Popover` · `channelDot()`, `channelLabel()` (`lib/channels.ts`).

## Page rules
1. **Header.** Every page starts with `PageHeader`: a short sentence-case title naming the place (not a greeting), an optional eyebrow for context (brand, date, parent), one line of description, at most one primary and one secondary action. List and landing pages may add one `art={<Spot …/>}`; detail pages don't.
2. **Layout.** Cards on the page background with `gap-5`; vary widths (`lg:grid-cols-12` with 8/4, 7/5 spans) rather than rows of equal cards. Card padding comes from `Card`; titles via `CardHeader` (17px display, medium weight).
3. **Type.** Headings use the display face at weight 500, never 600–700. Sizes: 12–13px meta, 14px body and controls, 15px descriptions, 17px card titles, 28–32px page titles. No `uppercase`, no wide `tracking-*`, nothing below 12px. Numbers `tabular`.
4. **Colour.** Only tokens. Accent sparingly: the primary action, the current selection, one key figure. Accent-coloured text is `text-[var(--accent-ink)]`.
5. **States.** Loading: `Skeleton` shapes that match the content, or `PageLoading` for a whole page; never a bare "Loading…". Empty: `EmptyState` with a fitting `Spot`, a specific sentence about what goes here and the one action that fills it. Errors: say what failed and what to do, in `--danger` text or a soft danger panel; keep `LoadFailed`/`ErrorView` where they exist.
6. **Controls.** `Input`/`Select`/`Textarea`/`Field`, or the `field` class on raw elements. Links that act as buttons use `buttonClass`. Inline text links: `font-medium text-[var(--accent-ink)] hover:underline`.
7. **Confirm and celebrate.** Replace `window.confirm` with `await confirmAction({ title, body, confirm, tone })`. After the server confirms an approval, a schedule, a publish or a campaign start, call `celebrate()` once.
8. **Status chips.** Draft → neutral · In review → accent · Changes requested → warning · Approved → success · Scheduled → info · Published → success · Failed → danger.
9. **Motion.** Lists may stagger in with `className="rise" style={{"--i": i}}` (at most six items). Transitions name their properties (`transition-colors`, `transition-[transform,opacity]`); no `transition-all`, no `hover:scale` on cards, nothing that loops unless it is live (loaders, art).
10. **Copy.** Sentence case; no trailing period on labels, buttons or titles; no exclamation marks; no hype words; changes say what they compare to ("+12% vs last month"). Keep honest states ("not set up", "sample", "no data") exactly as honest as before.
11. **Phones.** Everything stacks; no horizontal page scroll at 375px; primary controls at least 40px tall; wide tables scroll inside their card.
12. **Keep behaviour.** Redesign never changes what a page does, which API it calls or the words automated checks look for (`scripts/ui/journeys.mjs`, `scripts/ui/smoke.mjs`, `apps/web/test`).

**Checked so far:** shell, Home and the style guide in a browser, light and dark, 1440 wide. Pages restyled in the 2026-12-01 pass are listed in `docs/39-programme-report.md`.
