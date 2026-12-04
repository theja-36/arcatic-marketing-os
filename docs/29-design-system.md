# 29 — Arcatic design system (v3, "ink and paper")

Approved 2026-12-04. Replaces v2 ("festive doorstep", 2026-12-01), which the owner found too artistic and cluttered. Source of truth: `packages/ui/src/tokens.css` (tokens), `packages/ui/src/index.tsx` (primitives), `apps/web/components/art/*` (mascot, marks, motion), `apps/web/components/shell/*` (shell, popover, confirm dialog). Review everything at `/styleguide` (local demo builds only).

## Direction
- **Product.** Arcatic helps small Indian businesses and agencies plan, write, approve and publish their brand's posts, in English and Telugu, and learn what works.
- **Character.** Comic, calm, premium: personality in a few moments, quiet everywhere else.
- **World.** Ink on paper, like a comic strip: near-white paper, near-black ink, one orange-red accent, a yellow highlighter.
- **Moments.** The comic panel on Home, the mascot on entry screens and empty states, the ink star when something is approved or scheduled. Everything else is quiet chrome.
- **Signature.** The ink outline with a hard offset shadow (`--panel`), and the speech bubble: the logo, the mascot and empty-state text are all speech bubbles, because posts are a brand speaking.

## Tokens
| Group | Tokens |
|---|---|
| Surfaces | `--bg` (page), `--surface` (cards), `--surface-2` (hover, tracks, notices), `--surface-3`, `--sidebar` |
| Ink and text | `--ink` (outlines and comic shadows), `--text`, `--text-muted`, `--text-subtle` (meta only) |
| Lines | `--border` (hairlines), `--border-strong` (controls) |
| Action | `--accent` orange-red fills, with **ink** text on them (`--accent-fg`); `--accent-ink` for accent text and links; `--accent-soft` tints |
| Comic | `--panel` (1.5px ink outline + 4px hard shadow), `--panel-sm` (2px); classes `.panel` and `.hl` (highlighted word); `--hl` highlighter yellow (mascot and highlights only) |
| Status | `--success`, `--warning`, `--danger`, `--info` (with text, never colour alone) |
| Art | `--art-*` are kept for old code but mapped to ink, greys and the accent; new code doesn't use them |
| Shape and motion | radius 10 (controls) · 14 · 18 (cards, panels); `--ease` `cubic-bezier(.22,1,.36,1)`, `--dur` 140ms |
| Type | Figtree (interface) · Bricolage Grotesque at 600 (titles, figures) · Anek Telugu for Telugu |

## Primitives (`@arcatic/ui`)
`Button` (primary = accent, ink outline, hard shadow that the press pushes into · secondary · soft · ghost · danger; sm 32 · md 40 · lg 48) and `buttonClass` · `Card` (quiet hairline; `panel` for the page's one comic panel; `interactive` lifts into a small comic shadow on hover) · `CardHeader` · `Input`, `Select`, `Textarea`, `Label`, `Field` (focus = ink ring) · `Segmented` (selected = ink outline) · `Badge` · `Skeleton` · `Kbd` · `Avatar` (initials in an ink ring) · `PageHeader` (title, one-line description, actions; `eyebrow` and `art` are accepted and ignored) · `Metric` · `EmptyState` (small mascot art, title, body in a speech bubble, action) · `ProgressBar`.
Web-only: `Mascot` (moods happy, calm, oops, sleepy, wow) · `Spot name=…` (the mascot plus one ink icon that says what the place is for) · `DoorstepScene` (mascot with sample posts in speech bubbles, for entry screens) · `MugguMark`/`Wordmark` (speech-bubble logo) · `MugguLoader` (three ink dots) · `PageLoading` · `MugguTrack` (ink stepper) · `celebrate()` (ink star) · `confirmAction()` · `Popover` · `channelDot()`, `channelLabel()`. The old file and export names are kept so callers didn't change.

## Page rules
1. **Less is the point.** One idea per section. No header art, no coloured icon tiles, no decorative illustration outside empty states and entry screens. Notices are one short line on `--surface-2`, keeping every fact (sample data, not connected, prices, limits).
2. **Header.** `PageHeader` with a sentence-case title naming the place and at most one line of description; at most one primary and one secondary action.
3. **One comic panel per page.** The focal surface gets `.panel` / `Card panel`; the active nav item, today in a calendar and selected options get `--panel-sm`. Everything else is a hairline card. No soft drop shadows except popovers and dialogs (which are comic panels too).
4. **Colour.** Neutral chrome. The accent marks the primary action, the current selection or the one number that matters. Channel dots stay (they mean something). Charts: one accent series, the rest neutral.
5. **Type.** Display face at 600 for titles and figures; 12–13px meta, 14px body, 15px descriptions, 17px card titles, 28–36px page titles; sentence case, no uppercase labels, numbers `tabular`.
6. **States.** Loading: `Skeleton` shapes or `PageLoading`. Empty: `EmptyState` with a fitting `Spot`. Errors: say what failed and what to do.
7. **Confirm and celebrate.** `confirmAction()` instead of `window.confirm`; `celebrate()` once after the server confirms an approval, schedule, publish or campaign start.
8. **Motion.** Short rises on entry, the mascot's bob and blink, the press on primary buttons. Nothing else loops. Reduced motion turns it all off.
9. **Copy.** Sentence case; no trailing period on labels and titles; no exclamation marks; honest states stay honest.
10. **Phones.** Everything stacks; no horizontal page scroll at 375px; controls at least 40px; the calendar opens in Agenda.
11. **Keep behaviour.** A restyle never changes what a page does, which API it calls or the words automated checks look for (`scripts/ui/journeys.mjs`, `scripts/ui/smoke.mjs`, `apps/web/test`).
