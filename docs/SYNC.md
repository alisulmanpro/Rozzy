# Cloud database and sync (Task 17)

## What goes to the cloud
Per shop: **products, customers, bills (with their items), customer ledger entries, bill payments, stock movements.**
Not synced: the cart draft, settings, the phone's own language/session. Each shop's data is separate: every call
carries that shop's token, and the server only reads rows with that shop id.

## How a phone and the server talk
- First phone: Settings › Cloud backup › "Cloud backup chalayein". It registers the shop (`POST /v1/sync/register`),
  gets a secret **shop token** (stored in `expo-secure-store`, the server keeps only its hash), and sends what exists.
- Second phone: "Code dikhayein" on the first phone, type the code (`<shop id>.<token>`) on the second phone
  ("Is dukaan se judein"). The code is a password: whoever has it can read the shop's data.
- `POST /v1/sync/push` (max 100 records), `GET /v1/sync/pull?since=<cursor>&limit=`. Every record has a `seq`; a phone
  remembers the last `seq` it applied. `DELETE /v1/sync/shop` erases the cloud copy.
- **Local side:** database v5 adds `sync_outbox` (what changed), `sync_meta` (time of the last real edit), `sync_config`,
  and **triggers** that note every relevant write in the same transaction. No repository code had to change. The
  outbox holds only "what" (entity + id); the data is read when it is sent. Triggers stay quiet while sync is off or while
  pulled data is written (no echo). Instead of per-row `sync_state` / `deleted_at` columns the outbox is used, and a
  deleted product is `is_active = 0` (a change like any other).
- Pull pages are applied in **one transaction with the cursor**: all or nothing. A failed page is retried next time.

## Conflict rules
| Data | Rule | Why it is safe |
|---|---|---|
| Bills, ledger, bill payments, stock movements | append-only; the same id twice is ignored | pushing twice changes nothing |
| Bill cancel | `finalized` → `cancelled` is the only change; the stock "return" and udhaar reversal are new rows | cancel on two phones = one cancel |
| Products, customers | last edit wins by the time of the **edit** (`sync_meta`, not `updated_at`, which a sale also changes) | a sale never hides an edit |
| Stock | never overwritten. A product record carries `stock_base_milli` = stock − sum(movements); stock = base + sum(movements) | two phones selling the same product add up |
| Bill `paid_paisa` | sent as paid at creation; later payments are `bill_payment` records added once each | no double payment |
| Bill numbers | the phone that made the shop: `001`, `002`. A phone that joined: its own code, `K3-001` | two offline phones never clash on `UNIQUE(shop, bill_number)` |

## Backend
`backend/app/sync/` (SQLAlchemy). SQLite for dev and tests, PostgreSQL with `ROZZY_DATABASE_URL=postgresql+psycopg://...`.
Tables are created by **Alembic**: `cd backend && alembic upgrade head` (production sets `ROZZY_ENV=production`, which
turns the automatic dev table creation off). `ROZZY_MAX_SYNC_BODY_BYTES` (default 512 KB) is the push size limit.

## Data flywheel (Settings › "Rozzy ko behtar banane mein madad", OFF by default)
After a bill is saved, with consent and cloud backup on, the phone sends `{text, final_items}`: the sentence(s) the
shopkeeper said, with phone numbers, e-mails and the customer's name removed (`domain/scrub.ts`), and the bill lines
the shopkeeper really made. The server stores it **without the shop id** (`POST /v1/training/samples`).
`backend/scripts/export_training_samples.py` writes a CSV for a person to review; reviewed rows can go into `nlu/data`
and be used to retrain (`docs/NLU.md`). Not automatic on purpose.

## Tests
- `mobile/tests/sync.test.ts`: two phones with real repositories and SQLite, server rules in memory: first load (more than
  100 records), a bill with udhaar, both phones selling offline, repeated sync, payment on the other phone, cancel,
  product edit vs sale, sync off, a failed pull.
- `backend/tests/test_sync.py`: register/token, shop isolation, idempotent push, LWW, cancel, paging, limits, Alembic.

## Not done / needs Ali
- **Real server:** a PostgreSQL database and hosting (Task 18 has the Docker setup). Until then the app only talks to a dev server.
- Background sync runs every 5 minutes and when the app opens, on wifi only. Battery rules are not done (needs `expo-battery`).
- Product delete is a soft delete; if the same product is edited on two phones at the same millisecond one wins.
- Tested with the in-memory server model, not yet with two real phones against a running API.
- No "forgot the code" recovery: the first phone shows the code again; if all phones are lost the cloud copy cannot be reached.
