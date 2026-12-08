# 0002 — Zustand for app state, a reducer for the voice screen

**Date:** 2026-12-08 · **Task:** 8

## Problem
Voice items reached the Bill screen through `pendingCartBridge` (a module variable + AsyncStorage). Old items could
come back (B21), and the screens reloaded everything on every focus.

## Decision
- **Zustand** stores in `state/`: `cartStore` (the bill being made), `sessionStore` (the signed-in shop),
  `dataVersion` (counters that tell screens to read again). Small, no provider, works outside React (the draft sync).
- **Voice screen** = `useReducer(voiceReducer)` from `domain/voice/voiceMachine.ts`. A plain reducer, not XState:
  seven phases fit in one readable `switch`, it has no dependency, and it is tested in Node.
- **Data refresh rule:** every write reports what it changed; only screens showing that data read again.

## Cost
Two kinds of state (store vs. screen state). Rule: if two screens need it, it goes in a store; otherwise it stays
in the screen.
