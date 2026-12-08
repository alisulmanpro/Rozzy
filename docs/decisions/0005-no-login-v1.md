# 0005 — No login in v1 (D3), DB encryption as a plan (D8)

**Date:** 2026-12-08 · **Task:** 11 · **Chosen by Claude, Ali can reverse.**

One shop on one phone has no account, so the fake OTP screen was removed instead of made real. No tokens, no JWT.
SQLCipher (`expo-sqlite` `useSQLCipher`) stays a documented plan because it needs a native rebuild and a database
migration. Reasons and the later path (provider auth, secure-store tokens): `docs/SECURITY.md`.
