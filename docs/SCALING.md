# Scaling plan (Task 18): what to do, and at what size

## Now (1 VPS, 1 to ~2000 shops)
`docker compose up`: Caddy (HTTPS) → API (gunicorn, 2 workers) → PostgreSQL. `API_REPLICAS=2` in `.env` gives 2 API
containers behind Caddy (round-robin, unhealthy ones skipped through `/v1/ready`). One 2-core VPS is enough by the numbers in `docs/LOAD.md`.

## Add when it is needed (not built, on purpose)
| Sign | Do |
|---|---|
| CPU over 70% for an hour, or p95 over 300 ms | more workers/replicas, or a bigger VPS (parse is CPU work) |
| Rate limit / cache must be shared between replicas | Redis for the limiter and cache |
| Database CPU or disk is high, `sync_records` over ~50 million rows | read replica for pulls, partition `sync_records` by shop, archive old shops |
| Users in other countries feel slow voice | a second region for `/v1/parse` only (it needs no database) |
| The API must survive one server dying | 2 VPS + managed PostgreSQL with automatic failover. **Autoscaling and high availability are not needed yet**; at one shop per phone the app already works without the server |

## Push notifications and background jobs: PLAN ONLY (ask Ali before building)
Ideas from the parking lot: udhaar reminder to a customer, low-stock alert, daily summary.
- Local notifications (`expo-notifications`, scheduled on the phone from the phone's own data): enough for "low stock" and
  "udhaar older than N days", no server and no push token. **Recommended first.**
- Server push (FCM) is only needed to wake a phone from the cloud (for example "the other phone made a bill"). It needs a
  device-token table, a queue (RQ/Celery/arq on Redis) and a worker container. Do it only if shopkeepers ask.
- Messages to customers (WhatsApp/SMS) are a different product with its own cost and rules: decide separately.
