# 0001 — Layers: domain, data, state, features, shared

**Date:** 2026-12-08 · **Task:** 7

## Problem
Screens of 650–820 lines mixed UI, SQL and business rules. A new developer could not find where a rule lives, and
rules could not be tested without a phone.

## Decision
Five folders with one-way imports (diagram in `docs/ARCHITECTURE.md`). `domain/` is plain TypeScript and is
tested in Node. Screens reach data only through `useServices()`. ESLint enforces it. No file over 300 lines.

## Why not something bigger
No Redux, no clean-architecture "use case" classes, no inversion-of-control library. One function
(`createAppServices`) and one React context are enough for an app of this size, and easy to read.

## Cost
More files. Each file is small and has one job, so this is the cost we want.
