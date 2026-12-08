# 0003 — One theme file, light + dark, and a small UI kit

**Date:** 2026-12-08 · **Task:** 9

## Decision
- `shared/theme/colors.ts` holds both palettes with the same keys; nothing else may contain a color
  (checked by `tests/theme.test.ts`, which also checks WCAG AA contrast for the text pairs we use).
- `makeStyles((colors, shadows) => …)` builds a style sheet per scheme once and caches it.
- `app.json` → `userInterfaceStyle: "automatic"`: the app follows the phone. (Needs a new native build.)
- The Voice screen stays dark in both modes (`voicePalette`).
- `shared/ui`: Button, IconButton (48 dp, label required), TextField, ListRow, Chip, Card, Badge, Sheet,
  EmptyState, ErrorState, Skeleton/LoadingList, ErrorBoundary, OfflineBanner. A gallery screen
  (Settings › Developer › Components gallery) shows them all in the current theme.
- Noto Nastaliq Urdu is loaded for Urdu script (what the phone heard), shown right to left.

## Why not a UI library (Tamagui, NativeBase, Paper)
They bring their own look and a lot of code. We need ten small parts that match our design.
