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
Accessibility already in place: skip link, `:focus-visible` ring on all controls, `aria-current` on navigation, `role="status"` for feedback, drag has a non-drag alternative. Light theme values changed on 2026-11-26 to reach 4.5:1 on the surfaces they sit on: `--text-subtle` `#6d6558`, `--success` `#096a47`, `--warning` `#874e05`.

**Checked (2026-11-26)** by `node scripts/ui/smoke.mjs`: contrast of visible text, labels, headings, landmarks, small-screen touch targets, horizontal overflow, keyboard focus visibility and reduced motion, every route, light and dark, desktop and mobile (own checks against a fixture backend; results in `docs/evidence/ui/`). **Not audited:** axe or another standard tool, screen readers, text over gradients, content below the first screenful in screenshots, populated screens, Safari and Firefox.
