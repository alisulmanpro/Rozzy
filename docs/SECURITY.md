# Security (Task 11 + 12)

Short threat model for Rozzy v1. Honest about what is **not** protected.

## What Rozzy holds
- Shop data on the phone (SQLite): bills, products, customers (name, phone), udhaar balances.
- A FastAPI server that only turns a sentence into items. It stores nothing and has no user data.

## Decisions
- **Shop token (Task 17).** Cloud backup has no accounts either: the first phone registers the shop and gets a random
  token. It is kept in `expo-secure-store` on the phone and only its SHA-256 hash on the server. Anyone with the code
  (`<shop id>.<token>`) can read that shop's cloud copy, so it is shown only on request. This is the "tokens in
  secure-store" part; there is still no JWT or user login.
- **D3 — no login in v1.** The shop lives on one phone, so there is nobody to log in *to*. The old phone + OTP
  screen checked nothing, so it was removed: a fake login only looks secure. `LoginScreen` is now a plain
  "open shop" screen. Because there is no account there are **no tokens** (nothing to put in `expo-secure-store`)
  and **no JWT** on the backend. When accounts and cloud sync arrive (Phase D) use a provider (Firebase Auth /
  Supabase / Twilio Verify), tokens in `expo-secure-store` and a JWT dependency in FastAPI. Do not build our own
  password system.
- **D8 — database encryption is a plan, not done.** `expo-sqlite` can use SQLCipher (config plugin option
  `useSQLCipher: true`, key set with `PRAGMA key`, the key kept in `expo-secure-store`). It needs a new native build
  and a migration of the existing database file, so it is not switched on yet. Android already sandboxes the file
  per app, and `allowBackup` is off, so another app or a cloud backup cannot read it. A rooted phone can.
- **No certificate pinning.** Pinning breaks the app when the certificate rotates and we do not control a domain
  yet. HTTPS with normal certificate checks is enough for sentences without personal data. Revisit when we own the API
  domain.

## Threats and what stops them
| Threat | Defence |
|---|---|
| Someone reads the API traffic | Production builds accept only `https://` (`normalizeAndValidateUrl`); `usesCleartextTraffic` is on only in non-production builds (`app.config.js`) |
| Someone points the app at a fake server | The "server address" setting is hidden in production and `setApiUrl` throws there |
| Server abused / flooded | Per-client rate limit (429 + `Retry-After`), body size limit (413), text max 2000 chars, items capped (`ROZZY_MAX_ITEMS`) |
| Browser attacks on the API | No CORS unless `ROZZY_CORS_ORIGINS` is set; `nosniff`, `X-Frame-Options: DENY`, CSP `default-src 'none'`, `no-store`; `/docs` off when `ROZZY_ENV=production` |
| Swapped or half-copied model file (joblib runs code) | The backend verifies the SHA256 of the model against its `.sha256` file and refuses to start on a mismatch |
| Leaked secrets in git | `gitleaks` runs in CI. Secrets only in env / secret manager |
| Vulnerable dependencies | `pip-audit` and `pnpm audit --prod` in CI. Patched versions of Metro tooling packages are forced in `mobile/pnpm-workspace.yaml` |
| APK reverse engineering | R8/ProGuard + resource shrinking on in release builds. No secrets are in the app |
| Customer data in logs | App logs print errors only, never names or phone numbers. Keep it so |
| Phone stolen | Not covered by the app. Use the phone's screen lock (SQLCipher would help here, D8) |

## What logout does
Logout removes the shop session from the app (back to the login screen). It **keeps** the shop, bills and customers
in the database on the phone, because this is the shopkeeper's own ledger. "Delete all data" is a separate action
(see Task 6 notes in `docs/ARCHITECTURE.md`).

## Environment variables (backend)
`ROZZY_ENV` (`production` hides docs), `ROZZY_RATE_LIMIT` (requests per minute per client, default 60),
`ROZZY_MAX_BODY_BYTES` (default 8192), `ROZZY_MAX_ITEMS` (default 30), `ROZZY_CORS_ORIGINS` (comma list, default none),
`ROZZY_TRUST_PROXY` (read the client IP from `X-Forwarded-For` behind a reverse proxy).

## Mobile build variables
`EXPO_PUBLIC_APP_ENV=production` (set in `eas.json` production profile) turns on HTTPS-only and hides the server
setting. `EXPO_PUBLIC_API_URL` is the API address; the value in `eas.json` is a placeholder until the real domain exists.

## Checklist before a release
- [ ] `eas.json` production `EXPO_PUBLIC_API_URL` is the real `https://` address
- [ ] Release APK installed on a real phone: voice works over HTTPS, an `http://` address is refused
- [ ] Reverse proxy with TLS in front of FastAPI, `ROZZY_ENV=production`, `ROZZY_TRUST_PROXY=1`
- [ ] CI security job green (gitleaks, pip-audit, pnpm audit)
