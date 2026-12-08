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

## Phone database (`mobile/src/core/database/`)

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

## Planned (not built yet)

- Voice: Whisper on the server first, small on-device model later (needs offline plan).
- Intent classifier: add_items / remove_item / undo / show_total / confirm / cancel.
- PostgreSQL + sync endpoints (idempotent, unique IDs), data flywheel (see `docs/NLU.md`).
- Website (Next.js) and desktop (Tauri/Electron) sharing a TypeScript billing package.
