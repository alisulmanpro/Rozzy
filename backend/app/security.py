"""Backend safety layer (Task 12): body size limit, rate limit, security headers, request id.

Plain ASGI middleware, no extra packages. Settings come from environment variables so production can
change them without code:

  ROZZY_MAX_BODY_BYTES   largest request body (default 8192; a sentence is at most 2000 characters)
  ROZZY_RATE_LIMIT       requests per client per minute for /parse (default 60; 0 = off)
  ROZZY_TRUST_PROXY      "1" when a reverse proxy sets X-Forwarded-For (then its first address is the client)
  ROZZY_CORS_ORIGINS     comma separated allow-list for browsers (default: none; the phone app is not a browser)

The rate limiter keeps counts in memory, so it protects one server process. Behind several processes put the
limit in the reverse proxy too (docs/SECURITY.md).
"""
import json
import os
import time
import uuid
from collections import defaultdict, deque

MAX_BODY_BYTES = int(os.getenv("ROZZY_MAX_BODY_BYTES", "8192"))
# a sync push is up to 100 records (a bill with its items is a few KB each)
MAX_SYNC_BODY_BYTES = int(os.getenv("ROZZY_MAX_SYNC_BODY_BYTES", "524288"))
RATE_LIMIT = int(os.getenv("ROZZY_RATE_LIMIT", "60"))
RATE_WINDOW_S = 60.0
TRUST_PROXY = os.getenv("ROZZY_TRUST_PROXY", "") == "1"
CORS_ORIGINS = [o.strip() for o in os.getenv("ROZZY_CORS_ORIGINS", "").split(",") if o.strip()]
# paths that must always answer (health checks); they are not rate limited
UNLIMITED = {"/health", "/v1/health"}

SECURITY_HEADERS = [
    (b"x-content-type-options", b"nosniff"),
    (b"x-frame-options", b"DENY"),
    (b"referrer-policy", b"no-referrer"),
    (b"cache-control", b"no-store"),
    (b"content-security-policy", b"default-src 'none'; frame-ancestors 'none'"),
]


async def _send_json(send, status, body, extra=()):
    raw = json.dumps(body).encode()
    headers = [(b"content-type", b"application/json"), (b"content-length", str(len(raw)).encode()), *extra]
    await send({"type": "http.response.start", "status": status, "headers": headers})
    await send({"type": "http.response.body", "body": raw})


class RateLimiter:
    """Sliding window: at most `limit` hits per `window` seconds per key."""

    def __init__(self, limit, window=RATE_WINDOW_S, clock=time.monotonic):
        self.limit, self.window, self.clock = limit, window, clock
        self.hits = defaultdict(deque)

    def check(self, key):
        """Returns 0 when allowed, else the seconds to wait."""
        if self.limit <= 0:
            return 0
        now = self.clock()
        q = self.hits[key]
        while q and now - q[0] >= self.window:
            q.popleft()
        if len(q) >= self.limit:
            return max(1, int(self.window - (now - q[0])) + 1)
        q.append(now)
        if len(self.hits) > 10_000:          # forget idle clients, so memory stays small
            for k in [k for k, v in self.hits.items() if not v or now - v[-1] >= self.window]:
                del self.hits[k]
        return 0


class SecurityMiddleware:
    def __init__(self, app, limiter=None, max_body=None):
        self.app = app
        self.limiter = limiter if limiter is not None else RateLimiter(RATE_LIMIT)
        self.max_body = max_body if max_body is not None else MAX_BODY_BYTES

    @staticmethod
    def _client(scope, headers):
        if TRUST_PROXY and b"x-forwarded-for" in headers:
            return headers[b"x-forwarded-for"].decode("latin-1").split(",")[0].strip()
        client = scope.get("client")
        return client[0] if client else "unknown"

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        headers = dict(scope["headers"])
        max_body = MAX_SYNC_BODY_BYTES if scope["path"].endswith("/sync/push") and self.max_body == MAX_BODY_BYTES else self.max_body
        request_id = headers.get(b"x-request-id", b"").decode("latin-1")[:64] or uuid.uuid4().hex
        base = [(b"x-request-id", request_id.encode("latin-1", "ignore"))]
        id_header = {"request_id": request_id}

        async def send_with_headers(message):
            if message["type"] == "http.response.start":
                message["headers"] = [*message.get("headers", []), *SECURITY_HEADERS, *base]
            await send(message)

        # 1. body size: refuse by Content-Length first, then count the bytes that really arrive
        declared = headers.get(b"content-length")
        if declared is not None and declared.isdigit() and int(declared) > max_body:
            await _send_json(send_with_headers, 413, {"detail": "request too large", **id_header})
            return

        # 2. rate limit (only the work-doing paths)
        if scope["path"] not in UNLIMITED:
            wait = self.limiter.check(self._client(scope, headers))
            if wait:
                await _send_json(send_with_headers, 429, {"detail": "too many requests", **id_header},
                                 [(b"retry-after", str(wait).encode())])
                return

        received = 0
        too_big = False

        async def counted_receive():
            nonlocal received, too_big
            message = await receive()
            if message["type"] == "http.request":
                received += len(message.get("body", b""))
                if received > max_body:
                    too_big = True
                    return {"type": "http.request", "body": b"", "more_body": False}
            return message

        started = False

        async def guarded_send(message):
            nonlocal started
            if too_big and not started:
                started = True
                await _send_json(send_with_headers, 413, {"detail": "request too large", **id_header})
                return
            if too_big:
                return
            started = started or message["type"] == "http.response.start"
            await send_with_headers(message)

        await self.app(scope, counted_receive, guarded_send)
