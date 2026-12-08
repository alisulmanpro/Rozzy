# Monitoring (Task 16)

Nothing here sends a sentence, product name, customer name or phone number. Ever.

## What exists in code
| Piece | Where | Turned on by |
|---|---|---|
| Backend JSON logs (one line per request: `request_id`, `method`, `path`, `status`, `latency_ms`) | `backend/app/observability.py` | always (`ROZZY_LOG_LEVEL`) |
| Backend metrics (request counts by status, latency histogram, app events) | `GET /metrics` (Prometheus text) | always; in production needs `ROZZY_METRICS_TOKEN` (`Authorization: Bearer ...`), otherwise 404 |
| Readiness | `GET /v1/ready` (model loaded), `GET /v1/health` (process alive) | always |
| Backend crash reports | Sentry (`sentry-sdk`, no request bodies) | `SENTRY_DSN` |
| App events | `POST /v1/events` (known names only, small values, max 50 per call) | app, unless the shopkeeper opts out |
| App crash reports | `@sentry/react-native`, `startCrashReporting()` | `EXPO_PUBLIC_SENTRY_DSN` and not opted out |
| Source maps for Sentry | `@sentry/react-native/expo` plugin, added by `app.config.js` | EAS secrets `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT` |
| Opt-out | Settings › "Anonymous usage data" (on by default, saved on the phone) | shopkeeper |

## App events
`app_start {ms}`, `bill_saved {items, voice_items, voice_edited, voice_removed}`, `voice_started`,
`parse_ok {ms, items, review}`, `parse_offline {ms, items, review}`, `parse_fail {outcome}`, `voice_items_confirmed` (name reserved, not sent yet),
`item_edited_after_voice {voice_items, voice_edited, voice_removed}`, `app_crash`.

## The real accuracy number
Per saved bill the app reports how many lines came from voice and how many of those the shopkeeper edited or
deleted. **Voice accuracy = 1 − (voice_edited + voice_removed) / voice_items**, summed over bills. This is the
number to watch after a model change (compare it with the offline `Test_human.csv` score).

## Dashboard and alerts (needs accounts, not done)
These need Ali's accounts, so only the wiring is in code:
1. Sentry: create a project for the app and one for the API, set the DSNs above. Crash-free sessions, release health
   and issue alerts are built into Sentry. Suggested alerts (Ali decides the numbers): crash-free sessions under 99%,
   any new issue in production.
2. Uptime: point UptimeRobot / BetterStack at `https://<api>/v1/health` (alert after 2 failures) and at `/v1/ready`.
3. API latency p50/p95 and 5xx rate: scrape `/metrics` with Grafana Cloud / Prometheus, or read the JSON logs.
   Suggested alert: 5xx over 2% for 5 minutes.
4. Play Console › Android vitals shows ANR and slow frames by itself once the app is on the Play Store.

## Done-when check ("crash on purpose")
Release build with `EXPO_PUBLIC_SENTRY_DSN` set: throw an error in a screen, the ErrorBoundary shows the retry view
and the error appears in Sentry. **Not tried yet** (no Sentry account here).
