# 0004 — Sentence parser as a strategy

**Date:** 2026-12-08 · **Task:** 7

`data/parsers/sentenceParser.ts` defines `SentenceParser { name; parse(text) }`. Today there is one: `serverParser`
(FastAPI `/parse`). The voice flow only knows the interface (`services.parser`), so an on-phone parser for offline
use (Phase D) can be added without touching the screens. Patterns are used only where they pay off: Repository
(data/), Strategy (parser), State machine (voice).
