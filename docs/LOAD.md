# Load test (Task 18)

## How
`python loadtest/load_parse.py http://localhost:8000 --concurrency 20 --seconds 12 --unique` (needs `pip install httpx`),
or `k6 run -e BASE=http://localhost:8000 loadtest/parse.js`. `--unique` sends a different sentence every time, so the
parse cache cannot help (the honest worst case).

## Result (2026-12-08)
Server: production setup (gunicorn + uvicorn workers, `ROZZY_ENV=production`, PostgreSQL 16 up, the model loaded by
every worker). Machine: a 4-core cloud sandbox where **the load generator ran on the same 4 cores**, so these numbers are
lower than a dedicated server would give.

| Workers | Concurrent clients | Sentences | Requests/s | p50 | p95 | p99 | Errors |
|---|---|---|---|---|---|---|---|
| 2 | 4 | unique | 454 | 9 ms | 14 ms | 18 ms | 0 |
| 2 | 20 | unique | 379 | 38 ms | 146 ms | 245 ms | 0 |
| 2 | 20 | 12 sentences repeating (cache on) | 472 | 22 ms | 134 ms | 210 ms | 1 of 5672 (a closed socket at the end of the run) |
| 1 | 20 | unique | 317 | 62 ms | 91 ms | 108 ms | 0 |
| 4 | 20 | unique | 359 | 26 ms | 187 ms | 292 ms | 0 |

What it means: one `/v1/parse` costs about 2 to 3 ms of CPU. A small VPS with 2 workers should handle **roughly 300 to 450
requests per second**, with p95 under 200 ms at 20 clients at the same time. One shopkeeper says a sentence every
10 to 30 seconds, so this is **thousands of shops** before the parse server is the problem. The 4-worker run is not faster
only because the generator needed the cores too; measure again on the real VPS.

## Not measured / limits
- Not run on the real VPS, and not through Caddy (HTTPS and the 2 instance setup were not started here: no Docker daemon).
- The rate limit (`ROZZY_RATE_LIMIT`, per client per minute) and the parse cache are **per worker**, not shared. With
  2 workers or 2 instances a client can send up to 2x the limit. Move them to Redis only if this ever matters.
- Sync (`/v1/sync/push` and `pull`) was tested for correctness on PostgreSQL, not for speed.

## The same tests on PostgreSQL
`TEST_DATABASE_URL=postgresql+psycopg://user@host:5432/dbname pytest backend/tests/test_sync.py` (the tables are dropped and
recreated, so use a throw-away database). On 2026-12-08 all 12 passed on PostgreSQL 16, and `alembic upgrade head` built the tables.
