"""Task 16: JSON logs, request metrics, privacy-safe app events, optional Sentry.

Privacy rule: logs and metrics never contain the sentence the shopkeeper said, item names, customer names or
phone numbers. They hold request id, method, path, status, latency, and small counters.
"""
import json
import logging
import os
import threading
import time
from collections import Counter

SENTRY_DSN = os.getenv("SENTRY_DSN", "")
METRICS_TOKEN = os.getenv("ROZZY_METRICS_TOKEN", "")
LATENCY_BUCKETS_MS = (25, 50, 100, 250, 500, 1000, 2500)

# events the app may report (docs/MONITORING.md). Anything else is refused, so nobody can use it to store text.
EVENT_NAMES = frozenset({
    "app_start", "bill_saved", "voice_started", "parse_ok", "parse_fail", "parse_offline",
    "voice_items_confirmed", "item_edited_after_voice", "app_crash",
})
MAX_EVENTS_PER_REQUEST = 50
MAX_PROPS = 6


class JsonFormatter(logging.Formatter):
    def format(self, record):
        out = {"ts": self.formatTime(record, "%Y-%m-%dT%H:%M:%S%z"), "level": record.levelname,
               "logger": record.name, "msg": record.getMessage()}
        extra = getattr(record, "fields", None)
        if extra:
            out.update(extra)
        if record.exc_info:
            out["exc"] = self.formatException(record.exc_info)
        return json.dumps(out, ensure_ascii=False, default=str)


def setup_logging(level=None):
    root = logging.getLogger()
    if not any(isinstance(h.formatter, JsonFormatter) for h in root.handlers):
        handler = logging.StreamHandler()
        handler.setFormatter(JsonFormatter())
        root.handlers = [handler]
    root.setLevel(level or os.getenv("ROZZY_LOG_LEVEL", "INFO"))


class Metrics:
    """Tiny in-process counters, shown at /metrics in the Prometheus text format."""

    def __init__(self):
        self._lock = threading.Lock()
        self.requests = Counter()          # (method-less path group, status)
        self.latency = Counter()           # bucket upper bound -> count
        self.latency_sum_ms = 0.0
        self.latency_count = 0
        self.events = Counter()            # (event name, outcome label)

    def observe(self, path, status, ms):
        with self._lock:
            self.requests[(path, status)] += 1
            self.latency_sum_ms += ms
            self.latency_count += 1
            for b in LATENCY_BUCKETS_MS:
                if ms <= b:
                    self.latency[b] += 1
            self.latency["+Inf"] += 1

    def event(self, name, label=""):
        with self._lock:
            self.events[(name, label)] += 1

    def render(self):
        with self._lock:
            lines = ["# TYPE rozzy_requests_total counter"]
            for (path, status), n in sorted(self.requests.items()):
                lines.append(f'rozzy_requests_total{{path="{path}",status="{status}"}} {n}')
            lines.append("# TYPE rozzy_request_latency_ms histogram")
            for b in (*LATENCY_BUCKETS_MS, "+Inf"):
                lines.append(f'rozzy_request_latency_ms_bucket{{le="{b}"}} {self.latency[b]}')
            lines.append(f"rozzy_request_latency_ms_sum {round(self.latency_sum_ms, 2)}")
            lines.append(f"rozzy_request_latency_ms_count {self.latency_count}")
            lines.append("# TYPE rozzy_app_events_total counter")
            for (name, label), n in sorted(self.events.items()):
                lines.append(f'rozzy_app_events_total{{event="{name}",outcome="{label}"}} {n}')
        return "\n".join(lines) + "\n"


METRICS = Metrics()
access_log = logging.getLogger("rozzy.access")


def _path_group(path):
    """Only known paths are labelled, so a scanner cannot create unlimited label values."""
    p = path[3:] if path.startswith("/v1/") else path
    return p if p in ("/health", "/ready", "/parse", "/events", "/metrics") else "/other"


class ObservabilityMiddleware:
    """Outermost middleware: logs one JSON line per request and feeds the metrics."""

    def __init__(self, app, metrics=None):
        self.app = app
        self.metrics = metrics or METRICS

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        start = time.perf_counter()
        info = {"status": 500, "request_id": ""}

        async def send_wrapper(message):
            if message["type"] == "http.response.start":
                info["status"] = message["status"]
                for k, v in message.get("headers", []):
                    if k == b"x-request-id":
                        info["request_id"] = v.decode("latin-1")
            await send(message)

        try:
            await self.app(scope, receive, send_wrapper)
        finally:
            ms = (time.perf_counter() - start) * 1000
            group = _path_group(scope["path"])
            self.metrics.observe(group, info["status"], ms)
            if group not in ("/health", "/ready", "/metrics"):
                access_log.info("request", extra={"fields": {
                    "request_id": info["request_id"], "method": scope["method"], "path": group,
                    "status": info["status"], "latency_ms": round(ms, 1)}})


def clean_event(raw):
    """One app event -> (name, props) or None. Props are small numbers, booleans or short words only."""
    if not isinstance(raw, dict) or raw.get("name") not in EVENT_NAMES:
        return None
    props = {}
    for k, v in list((raw.get("props") or {}).items())[:MAX_PROPS]:
        if isinstance(k, str) and len(k) <= 24 and isinstance(v, (int, float, bool)):
            props[k] = v
        elif isinstance(k, str) and len(k) <= 24 and isinstance(v, str) and len(v) <= 24 and v.replace("_", "").isalnum():
            props[k] = v
    return raw["name"], props


def init_sentry():
    """Crash reports for the server. Off unless SENTRY_DSN is set. No request bodies, no personal data."""
    if not SENTRY_DSN:
        return False
    try:
        import sentry_sdk
    except ImportError:
        logging.getLogger("rozzy").warning("SENTRY_DSN is set but sentry-sdk is not installed")
        return False

    def scrub(event, _hint):
        req = event.get("request") or {}
        req.pop("data", None)
        req.pop("cookies", None)
        req.pop("headers", None)
        return event

    sentry_sdk.init(dsn=SENTRY_DSN, send_default_pii=False, traces_sample_rate=0.0, before_send=scrub,
                    environment=os.getenv("ROZZY_ENV", "development"), release=os.getenv("ROZZY_RELEASE"))
    return True
