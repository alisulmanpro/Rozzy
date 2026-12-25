# Release (Task 20)

Everything below is **set up in the repo**. Anything marked **(Ali)** needs an account or a decision that only Ali can do.
Nothing in the pipeline publishes to users on its own: production in Play Console is always a draft that a person publishes.

## 1. Environments
| | development | staging | production |
| --- | --- | --- | --- |
| EAS profile | `development` (dev client), `e2e` | `preview` (APK), `staging` (store format) | `production` |
| App id | `com.miansemab.rozzy.dev` | `com.miansemab.rozzy.staging` | `com.miansemab.rozzy` |
| App name | ROZZY Dev | ROZZY Staging | ROZZY |
| API (`EXPO_PUBLIC_API_URL`) | `http://10.0.2.2:8000` (laptop) | `https://staging-api.rozzy.example` | `https://api.rozzy.example` |
| HTTP allowed | yes | **no** | **no** |
| Server address editable in Settings | yes | no | no |
| OTA channel | `development` | `staging` | `production` |
| Database | local | own staging PostgreSQL | production PostgreSQL |

Different app ids, so all three can be installed on the same phone. Check what a profile builds: `EXPO_PUBLIC_APP_ENV=staging npx expo config --type public`.
**(Ali) The two `.example` addresses are placeholders.** Buy/choose the domain, then change them in `mobile/eas.json` (3 places) and
`.github/workflows/ota-update.yml`, and put the same domain in `.env` on the server (`ROZZY_DOMAIN`).

**D7 package name:** the production id is still `com.miansemab.rozzy`. **(Ali) confirm it.** After the first upload to Google Play it can never change.

## 2. Signing
- Android release key: EAS creates and stores it (`eas credentials`). **Before the first release: `eas credentials` > Android > download the keystore and password,
  keep a copy in a password manager and one offline.** Losing it without Play App Signing means no more updates.
- Use **Play App Signing** (default for new apps): Google holds the real signing key, EAS's key is only the upload key, which Google can reset if lost. **(Ali) accept it when creating the app in Play Console.**
- Never commit a keystore (`gitleaks` would also catch it).

## 3. Versions
1. Decide the number (semver): fix = patch, new feature = minor, big or breaking = major.
2. Edit `mobile/app.json` `version`, add the entry in `CHANGELOG.md`, merge to `main`.
3. `git tag v1.0.1 && git push origin v1.0.1`. The workflow refuses a tag that does not match `app.json`.
`versionCode` is raised by EAS automatically (`appVersionSource: remote`, `autoIncrement: true`).

## 4. Build and upload (CI/CD)
| Trigger | Workflow | Result |
| --- | --- | --- |
| Pull request that touches `mobile/` | `preview-mobile.yml` | installable preview APK on EAS (staging API) |
| Tag `v*` | `release-mobile.yml` | checks, staging build, upload to Play **internal testing** |
| Manual run, profile `production` | `release-mobile.yml` | production build; with "submit" it is uploaded as a **draft** release (needs approval in the `production` environment) |
| Manual run | `ota-update.yml` | JavaScript-only update to a channel |
| Push to `main` (backend files) / manual | `deploy-backend.yml` | backend deploy |

**(Ali) one-time setup, about 1 hour:**
1. Expo account: `eas build:configure` is already done (projectId in `app.json`). Create an access token (expo.dev > Account > Access tokens) and add it as the repo secret `EXPO_TOKEN`.
1a. GitHub: for OTA updates add the variable `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` (Settings > Environments > staging and production > Variables), same public value as `mobile/eas.json`.
2. Play Console: create the app, upload the first build by hand once (Google requires it), then create a **service account key** and add it with `eas credentials` (Google Service Account Keys) so `eas submit` works.
3. GitHub: Settings > Environments: create `staging` and `production`; on `production` add yourself as **required reviewer**.
4. Branch protection on `main` (also still open from Task 1): require the CI checks and a pull request.

## 5. Over-the-air updates (EAS Update)
- `runtimeVersion` policy is `appVersion`: a phone only takes an update made for the **same app version**. Anything that changes native code
  (new native library, permission, plugin, SDK upgrade) needs a **new store build and a new version number**, never an OTA update.
- Flow: fix on `main` > run `ota-update.yml` with channel `staging` > check it on a staging phone > run it again with `production`.
- **Rollback:** `cd mobile && eas update:rollback --channel production` (goes back to the previous update, or to the embedded build). Or publish the previous good commit again.
  Test this once on staging before you need it: publish update A, publish update B, roll back, confirm the phone shows A.
- Updates download in the background and apply at the next app start (`checkAutomatically: ON_LOAD`). **Not tested on a device yet.**

## 6. Feature flags (kill switches)
`GET /v1/config` returns `{"flags": {"sync": true, "voice_v2": false}}`. Change them on the server without a release:
set `ROZZY_FLAGS='{"sync": false}'` in `.env` and `docker compose up -d api`. Phones read them at start (and keep the last answer offline).
- `sync = false`: the app stops cloud syncing (data stays on the phone, the user sees a calm message). Use it if sync ever damages data.
- `voice_v2`: reserved for the next voice engine; nothing reads it yet.
Add a flag: one line in `DEFAULT_FLAGS` (backend) and `FLAG_DEFAULTS` (`mobile/src/data/featureFlags.ts`), then `isEnabled('name')`.

## 7. Backend deploy and rollback
Server: one VPS with docker compose (`docs/SCALING.md`, `docs/DISASTER_RECOVERY.md`). Staging is a second compose stack (own `.env`, own database, own domain).
- `ops/deploy.sh <ref>`: backup, checkout, build, run migrations (`migrate` service), start, health check. If the health check fails it starts the previous version again by itself.
- `ops/deploy.sh --rollback`: back to the version before the last deploy, one command, also reachable from the manual run of `deploy-backend.yml`.
- Migrations must be **backward compatible** (add, never drop or rename in the same release), because the old code runs on the new schema during a rollback.
  A migration that cannot be undone needs a restore from the pre-deploy backup (`ops/restore.sh`).
- **(Ali)** create the VPS(es), install docker, clone the repo, fill `.env`, add the secrets `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_SSH_KEY`, `DEPLOY_PATH` per environment. **The deploy workflow and `deploy.sh` have not been run on a real server** (no docker in the build sandbox), so do the first deploy by hand and watch it.

## 8. Beta plan
1. Internal testing (Play, up to 100 testers by email): Ali + 2 team members, 3 days, run `docs/DEVICE_MATRIX.md`.
2. Closed testing: **5 real shopkeepers** for 2 weeks (Play requires a closed test with at least 12 testers for 14 days for new personal accounts before production; check the current rule in Play Console).
   Give them a short WhatsApp group, ask each to send 3 screenshots of wrong bills (Settings > privacy: samples off by default).
3. Fix what they find with OTA (JS) or a new tag (native). Only then: production draft, staged rollout 10% > 50% > 100% in Play Console.
4. Success for the beta: no crash on any of the 5 phones for 7 days, parse accuracy as in `docs/MONITORING.md`.

## 9. Release checklist
Before tagging:
- [ ] CI green on `main` (tests, coverage, security, workflow syntax)
- [ ] `CHANGELOG.md` entry, `mobile/app.json` version bumped
- [ ] `docs/DEVICE_MATRIX.md` run on the 3 phones for this version
- [ ] Staging build tried by a person, staging backend healthy (`/v1/ready`)
- [ ] Backend deployed to production **first** if the app needs a new endpoint; migrations ran
- [ ] Production API URL in `eas.json` is the real domain, HTTPS works, `/docs` closed, `ROZZY_METRICS_TOKEN` set
- [ ] Keystore backed up, Play App Signing on
- [ ] Store listing and privacy policy published (`docs/STORE_LISTING.md`)
After the production build is live:
- [ ] Draft > staged rollout 10%
- [ ] **48 hours of monitoring** (below), then 50%, then 100%

## 10. First 48 hours after a production release
Look at these at hour 1, 6, 24 and 48 (details in `docs/MONITORING.md`):
- Sentry: new crash groups for this release. More than 1% of sessions crashing = stop the rollout (Play Console > Halt) and roll back with OTA or a hotfix.
- `/metrics` (needs the token): `/parse` error rate under 1%, p95 latency under 500 ms, 429 count not rising.
- Uptime monitor on `/v1/ready`: no alerts.
- Voice edit rate (how often shopkeepers fix the parsed items): not worse than staging.
- Play Console > Android vitals: crash rate and ANR rate green; read the first reviews.
- Disk and backups on the server: last backup file is from today.
Rollback options, fastest first: **feature flag** (seconds) > **OTA rollback** (minutes, JS only) > **halt the Play rollout + hotfix tag** (hours) > **`ops/deploy.sh --rollback`** (backend).
