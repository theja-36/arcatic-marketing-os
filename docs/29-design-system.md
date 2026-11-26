# 29 — Arcatic design system (v1)

Source of truth: `packages/ui/src/tokens.css` (tokens) and `packages/ui/src/index.tsx` (primitives). Direction and rationale: doc 28 §5.

| Token group | Values |
|---|---|
| Surfaces | `--bg`, `--surface`, `--surface-2`, `--surface-3` (paper in light, midnight in dark) |
| Text | `--text`, `--text-muted`, `--text-subtle` |
| Lines | `--border`, `--border-strong` |
| Action / highlight | `--accent` (aurora violet) with `--accent-soft`, `--accent-fg`; `--accent-2` (ember) for attention that isn't an error |
| Status | `--success`, `--warning`, `--danger`, `--info` (always paired with an icon/dot + text) |
| Shape / depth / motion | `--radius-sm/--radius/--radius-lg`, `--shadow-1..3`, `--ease`, `--dur`; all motion disabled under `prefers-reduced-motion` |
| Type | `--font-display` (Fraunces, headings/metrics), `--font-sans` (Geist; Noto Sans Telugu fallback) |

Primitives: `Button` (primary/secondary/ghost/danger), `Card`, `Input`, `Badge` (dot + text), `EmptyState`, `ProgressBar`, `Skeleton`, `PageHeader`, `Metric` (with `sample` marker).
Patterns: section tabs live in the shell (`lib/nav.ts`), not in pages; demo/sample data is always labelled ("sample" marker, demo strip); "not configured" and "no data" are different states from zero.
Accessibility already in place: skip link, `:focus-visible` ring on all controls, `aria-current` on navigation, `role="status"` for feedback, drag has a non-drag alternative. **Not yet audited:** automated contrast/axe run, screen-reader pass, mobile layouts of every page.
