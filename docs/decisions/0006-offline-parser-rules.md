# 0006 — Offline parser is rule-based TypeScript (D6)

**Date:** 2026-12-08 · **Task:** 14 · **Chosen by Claude, Ali can reverse.**

The phone parser reuses the server's rule code (ported to TypeScript, same JSON fixtures on both sides) and replaces
only the ML tagger with rules. No on-device model: smaller app, no native build, easy to test. It is weaker, so every
offline answer is flagged for review. See `docs/OFFLINE.md`.
