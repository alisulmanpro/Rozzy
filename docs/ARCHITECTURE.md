# Architecture

```
┌─────────────┐  text (later: voice)   ┌──────────────┐    ┌──────────────┐
│ Mobile app  │ ─────────────────────► │ FastAPI      │───►│ rozzy_nlu    │
│ Expo RN     │ ◄───────────────────── │ /parse       │◄───│ (scikit-learn)│
│ SQLite      │       JSON items       └──────────────┘    └──────────────┘
└─────────────┘
```

## Principles

1. **ML extracts what was said. Code does the maths.** Quantity, unit and price come from the model;
   `unit_price`, `line_total`, `qty_base` come from `add_calculations()` using `Decimal`.
2. **Never guess silently.** Low confidence or missing info => `needs_review: true` and the app asks the shopkeeper.
3. **Offline first (app side).** Bills are written to SQLite on the phone first, synced to the cloud later.
4. **Price is never invented.** If the shopkeeper did not say a price, `price` is `null`; the app may use the saved catalogue price.

## Pipeline inside the model (`nlu/src/rozzy_nlu/`)

1. `tokenize` splits the sentence into lowercase tokens (comma becomes its own token).
2. **Tagger** gives every token a tag: `QTY UNIT PROD_B PROD_I PRICE CUR CONJ PER_UNIT PER_MARK TOTAL_MARK FILL`.
3. Items are split at `CONJ` (aur / or / te / ate / comma).
4. **Product classifier** (character n-grams) maps spellings to a canonical name (`khand` -> `cheeni`). Low confidence => `unknown`.
5. `parse_number` / `UNIT_LEX` turn words into numbers and standard units (`dedh` -> 1.5, `darjan` -> `dozen`).
6. `add_calculations` converts units (`pao` = 0.25 kg, `mann` = 40 kg, `dozen` = 12 piece) and computes totals.

## Phone database (`mobile/src/data/db/`)

- **One write at a time.** Every write goes through `writeQueue.ts` (`writeTransaction` / `enqueueWrite`). expo-sqlite's
  `withTransactionAsync` is not exclusive, so without the queue another screen's query could run inside a transaction.
  Never call the queue from inside a queued task (it would wait for itself).
- **Migrations.** `schema.ts` is always the latest schema (a fresh install gets it directly). An old database runs the
  steps in `migrations/` (`002_...`, `003_...`, `004_...`), each in its own transaction, then `PRAGMA foreign_key_check`.
  Before an upgrade the database is copied to `rozzy.backup.db`. A shipped migration never changes: add a new file.
- **One bill per Save.** The Bill screen makes a `client_bill_id` when it opens; `createBill` with the same id returns
  the same bill (UNIQUE index as a backstop).
- **Payments pay bills.** A payment pays the oldest open bills first (`bill_payments`), so open bills = ledger balance.
- **Bill cancel.** Stock comes back (`return` movement), the open udhaar is reversed (`adjustment` credit), the bill stays as `cancelled`.
- **Logout** closes the session (`session_active = 0`); the shop and its data stay, and login opens the same shop.
- **Cart draft** is saved in `cart_drafts` while the shopkeeper works and deleted in the bill's own transaction.

## Mobile app layers (`mobile/src/`, Task 7)

```
 app/ (routes, one line each)
   │
   ▼
 features/<area>/   screens + their hooks + components      ──┐
   │        │                                                │ useServices()
   │        ▼                                                ▼
   │     state/   Zustand: cart, session, data versions    data/ServicesProvider ─ createAppServices()
   │        │                                                │
   ▼        ▼                                                ▼
 shared/ui, shared/theme, shared/hooks                     data/repositories, data/db, data/api, data/parsers
   │                                                         │
   └──────────────────────────► domain/ ◄────────────────────┘
                  plain TypeScript: money, billing, units, cart, matching,
                  voice state machine. No React, no Expo, no database.
```

- **Who may import what** is checked by ESLint (`no-restricted-imports` in `mobile/eslint.config.js`):
  `domain/` imports nothing from the app; `data/` imports only `domain/`; screens never import
  `data/repositories`, `data/db`, `data/api` or `expo-sqlite`, they call `useServices()`.
- **DI.** `createAppServices(overrides, onChange)` builds one object with every service. Tests pass fakes
  (`tests/services.test.ts`). Each write calls `onChange('bills' | 'products' | ...)`.
- **Data refresh rule (Task 8).** `onChange` bumps a counter in `state/dataVersion.ts`. A screen that shows that
  data reloads when the counter moves (`useSearchList`, `useDataVersion`), not on every focus.
- **Cart.** `state/cartStore.ts` holds the bill being made. The Voice screen adds lines straight into it; the Bill
  screen reads it. `state/cartDraftSync.ts` saves it to `cart_drafts` 400 ms after a change and loads it once.
- **Voice.** `domain/voice/voiceMachine.ts` is the screen's state machine (idle → starting → listening →
  processing → asking / customItem → done). `features/voice/hooks/` wire the mic, the NLU turn and the voice.
- **Theme (Task 9).** `shared/theme/colors.ts` is the only file with color values (light + dark, same keys).
  Screens use `makeStyles((colors) => …)` and `useTheme()`. `tests/theme.test.ts` checks contrast and that no
  other file has a raw color.
- **Size rule.** No file in `src/` over 300 lines. When a screen grows, move logic to `domain/` or a hook and
  parts to `components/`.

Decisions with their reasons: `docs/decisions/`.

## Network and offline (Tasks 13, 14)

- `data/api/http.ts`: one `request()` for the whole app: timeout, cancel (`AbortSignal`), retry with backoff for safe
  requests only, `Retry-After`, `X-Request-ID`. Errors are `ApiError` with a kind (`domain/apiError.ts`), each with a
  Roman Urdu message. Responses are checked with zod (`data/api/schemas.ts`).
- `services.parser` is server first, phone parser as fallback: `docs/OFFLINE.md`. Security: `docs/SECURITY.md`.

## Sync, monitoring, deploy (Tasks 15-18)

- Speed: `docs/PERF.md`. Monitoring: `docs/MONITORING.md` (`data/telemetry/`, backend `observability.py`).
- Cloud sync: database v5 outbox + triggers, `data/sync/` (records, engine, cloud), backend `app/sync/`:
  `docs/SYNC.md`. The phone stays the source of truth; the cloud is a copy that other phones read.
- Deploy: `backend/Dockerfile`, `docker-compose.yml`, `ops/` (Caddy, backup/restore), `docs/LOAD.md`,
  `docs/DISASTER_RECOVERY.md`, `docs/SCALING.md`.
- Tests: `docs/TESTING.md` (pyramid, contract tests, coverage floor), `docs/DEVICE_MATRIX.md`, E2E flows in `mobile/e2e/`.
- Release: `docs/RELEASE.md` (3 environments in `mobile/app.config.js` + `eas.json`, OTA, feature flags `data/featureFlags.ts`,
  `ops/deploy.sh`, workflows in `.github/workflows/`), `docs/STORE_LISTING.md`, `CHANGELOG.md`.

## Planned (not built yet)

- Voice: Whisper on the server first, small on-device model later (needs offline plan).
- Intent classifier: add_items / remove_item / undo / show_total / confirm / cancel.
- PostgreSQL + sync endpoints (idempotent, unique IDs), data flywheel (see `docs/NLU.md`).
- Website (Next.js) and desktop (Tauri/Electron) sharing a TypeScript billing package.
