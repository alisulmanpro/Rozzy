# Testing (Task 19)

The test pyramid for Rozzy: many fast tests at the bottom, few slow ones at the top.

| Layer | Where | Count (2026-12-08) | Runs in CI | What it protects |
| --- | --- | --- | --- | --- |
| Unit: `domain` | `mobile/tests/domain`, `tests/*.test.ts` | most of 821 | yes | money, quantity, bill totals, voice rules, offline parser |
| Integration: repositories on a **real SQLite** | `task6Database`, `billRepository`, `sync`, `migration*` | ~150 | yes | SQL, migrations, stock, udhaar, sync between two phones |
| Backend API | `backend/tests` | 40+ | yes (also on PostgreSQL) | endpoints, limits, auth, sync |
| **Contract** | `nlu/tests/fixtures/api_contract.json` + `backend/tests/test_contract.py` + `mobile/tests/apiContract.test.ts` | 12 | yes | the phone and the server agree on the shape of `/v1/parse` |
| UI (React Native Testing Library) | `mobile/tests/ui` | 12 | yes | Bill screen, Voice screen (speech mock), Settings, Login, error screen |
| NLU regression | `nlu/tests/test_regression.py` | 3 | yes | model accuracy cannot fall under `models/*.metrics.json` |
| Performance | `mobile/tests/perf.test.ts` | 7 | yes | query counts + loose time budget with 1000 bills / 2000 products |
| Security | `mobile/tests/securitySearch.test.ts`, `backend/tests/test_api.py` | 30+ | yes | search is not SQL/pattern, rate limit, body limit, auth |
| End-to-end (Maestro) | `mobile/e2e/*.yaml` | 5 flows | **no, manual** | the whole app on a real phone/emulator |
| Real devices | `docs/DEVICE_MATRIX.md` | 3 phones | **no, manual** | speech, TalkBack, performance on cheap phones |

## Run it
```bash
cd mobile && pnpm test                 # all jest tests
cd mobile && pnpm run test:coverage    # + coverage with a floor (CI does this)
pytest                                  # from the repo root: nlu + backend
TEST_DATABASE_URL=postgresql+psycopg://... pytest backend/tests/test_sync.py   # sync on PostgreSQL
```

## Coverage
Measured 2026-12-08 (statements): `domain` 92.7%, `data` 77.5%, `state` 77.0%, `features` 67.0%, `shared` 59.5%.
Backend 90%+, NLU package 81-100%. The floor in `mobile/jest.config.js` is **domain 90%, everything else 70%**
(a little under today's numbers). CI fails if coverage falls under it. **Ali: the target is yours to change** (suggestion: raise
the floor by 2-3 points whenever the real number has stayed above it for a month; do not chase 100%).

## Contract tests: how they work
One JSON file holds 8 sentences and the exact answer the server gave. The Python test asks the live backend and
requires the same answer. The TypeScript test feeds the same answers to the zod schema the app uses.
- If the backend changes its answer on purpose: regenerate the file (script in the PR that added it: call `/v1/parse` for each
  request in the file, write the new `response`), review the diff, commit. The mobile test then shows if the app must change too.
- If the model is retrained, answers (confidence numbers) may change: regenerate the same way.

## NLU regression
`scripts/evaluate.py --write` saves the baseline in `nlu/models/rozzy_nlu_v3.metrics.json`. The test fails if
`sentence_exact`, `item_exact` or any field of the synthetic and dev sets is more than 0.5 points below it.
`Test_human.csv` (written by Ali and shopkeepers, Task 5) is **still empty**, so that check is skipped. Once it has
sentences: run `evaluate.py --write` once so its baseline is saved; until then the floor is 80% sentence accuracy.
Never train on it.

## End-to-end (Maestro): honest status
The 5 flows in `mobile/e2e/` (setup, add product, manual bill, voice bill, udhaar + payment) are written but
**have not been run**: the cloud sandbox has no Android emulator. Expect small text fixes on the first run
(see `mobile/e2e/README.md`). Voice: Maestro cannot speak, so the `e2e` EAS build (`EXPO_PUBLIC_E2E=1`) shows a box
where a sentence is typed; it goes through the same code as a spoken one. `app.config.js` refuses to build this box into
staging or production. Later: run them on a schedule on a device cloud (Maestro Cloud / Firebase Test Lab).

## Security checklist (OWASP MASVS-lite)
| Area | Status | Where |
| --- | --- | --- |
| Storage: data only in app-private SQLite, no backup to Google (`allowBackup: false`) | done | `app.json` |
| Storage: shop token in Keystore-backed secure store, never in SQLite/logs | done | `sync/cloud.ts` |
| Storage: database encryption (SQLCipher) | **plan only** (D8) | `docs/SECURITY.md` |
| Network: HTTPS only in staging/production, cleartext only in development | done, test | `app.config.js`, `apiHttp.test.ts` |
| Network: certificate pinning | not done (decision: not worth the lockout risk in v1) | |
| Auth: no accounts in v1 (D3); sync uses a long random shop token, server stores only its hash | done | `docs/SYNC.md` |
| Platform: only RECORD_AUDIO and audio permissions; no location, contacts, storage | done | `app.json` |
| Code: R8/ProGuard shrink + obfuscation in release | done | `app.json` |
| Code: no secrets in the app or repo (gitleaks in CI) | done | `ci.yml` |
| Input: search boxes, SQL injection, LIKE wildcards | done, test | `securitySearch.test.ts` |
| Input: API body/size/rate limits | done, test | `backend/tests/test_api.py` |
| Resilience: crash reporting without personal data | done | `docs/MONITORING.md` |
| Penetration test by a person | **not done** | before wide launch |
