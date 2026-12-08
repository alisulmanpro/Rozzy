from fastapi.testclient import TestClient
from app.main import app


def test_health_and_parse():
    with TestClient(app) as c:
        h = c.get("/health").json()
        assert h["status"] == "ok" and h["model"] == "rozzy_nlu_v3.joblib" and len(h["model_sha256"]) == 64
        r = c.post("/parse", json={"text": "10 kilo ata 160 rupee kilo k hisab se"})
        assert r.status_code == 200
        item = r.json()["items"][0]
        assert item["product"] == "ata" and item["line_total"] == 1600.0


def test_empty_text_rejected():
    with TestClient(app) as c:
        assert c.post("/parse", json={"text": ""}).status_code == 422


def test_d1_quantity_with_ki_is_the_rate():
    with TestClient(app) as c:
        item = c.post("/parse", json={"text": "3 kilo atta 100 rupee ki"}).json()["items"][0]
        assert (item["price_type"], item["price_per"], item["line_total"]) == ("per_unit", "kg", 300.0)


# ---------- Task 12: safety layer ----------
from app.security import RateLimiter, SecurityMiddleware
from fastapi import FastAPI


def test_v1_paths_work_and_old_paths_stay():
    with TestClient(app) as c:
        assert c.get("/v1/health").json()["status"] == "ok"
        r = c.post("/v1/parse", json={"text": "do kilo ata 40 rupee"})
        assert r.status_code == 200 and r.json()["items"][0]["product"] == "ata"


def test_security_headers_and_request_id():
    with TestClient(app) as c:
        r = c.get("/health", headers={"X-Request-ID": "abc-123"})
        assert r.headers["x-request-id"] == "abc-123"
        assert r.headers["x-content-type-options"] == "nosniff"
        assert r.headers["x-frame-options"] == "DENY"
        assert r.headers["cache-control"] == "no-store"
        assert c.get("/health").headers["x-request-id"]          # made when the app sends none


def test_big_body_is_refused_with_413():
    with TestClient(app) as c:
        r = c.post("/parse", content=b'{"text": "' + b"a" * 20000 + b'"}', headers={"content-type": "application/json"})
        assert r.status_code == 413
        assert r.headers["x-request-id"]


def test_too_long_text_is_422():
    with TestClient(app) as c:
        assert c.post("/parse", json={"text": "a " * 1500}).status_code == 422


def test_rate_limit_returns_429_with_retry_after_and_health_stays_open():
    small = FastAPI()
    small.add_middleware(SecurityMiddleware, limiter=RateLimiter(3))

    @small.get("/parse")
    def _p():
        return {"ok": True}

    @small.get("/health")
    def _h():
        return {"ok": True}

    with TestClient(small) as c:
        assert [c.get("/parse").status_code for _ in range(3)] == [200, 200, 200]
        r = c.get("/parse")
        assert r.status_code == 429 and int(r.headers["retry-after"]) >= 1
        assert all(c.get("/health").status_code == 200 for _ in range(10))


def test_rate_limiter_window_moves():
    now = [0.0]
    rl = RateLimiter(2, window=60, clock=lambda: now[0])
    assert rl.check("a") == 0 and rl.check("a") == 0
    assert rl.check("a") > 0
    assert rl.check("b") == 0                 # another client is not affected
    now[0] = 61
    assert rl.check("a") == 0                 # the window has passed


def test_too_many_items_are_cut_and_flagged(monkeypatch):
    import app.main as m
    monkeypatch.setattr(m, "MAX_ITEMS", 1)
    with TestClient(app) as c:
        r = c.post("/parse", json={"text": "do kilo ata aur teen kilo cheeni"}).json()
        assert len(r["items"]) == 1 and r["truncated"] and r["needs_review"]


def test_no_cors_by_default():
    with TestClient(app) as c:
        r = c.options("/parse", headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "POST"})
        assert "access-control-allow-origin" not in r.headers


def test_docs_are_open_in_dev():
    with TestClient(app) as c:
        assert c.get("/docs").status_code == 200


# ---- Task 16: monitoring ----
def test_events_accepts_known_events_and_drops_the_rest(client):
    r = client.post("/v1/events", json={"events": [
        {"name": "bill_saved", "props": {"items": 3}},
        {"name": "parse_fail", "props": {"outcome": "timeout", "text": "do kilo ata"}},
        {"name": "steal_text", "props": {}},
        "junk",
    ]})
    assert r.status_code == 202
    assert r.json() == {"accepted": 2, "ignored": 2}


def test_event_props_keep_only_small_safe_values():
    from app.observability import clean_event
    name, props = clean_event({"name": "parse_ok", "props": {"n": 2, "ok": True, "text": "do kilo ata 40 rupee",
                                                              "label": "slow_net", "obj": {"a": 1}}})
    assert name == "parse_ok" and props == {"n": 2, "ok": True, "label": "slow_net"}


def test_events_limit(client):
    r = client.post("/v1/events", json={"events": [{"name": "app_start"}] * 51})
    assert r.status_code == 422


def test_metrics_count_requests_without_any_text(client):
    client.post("/v1/parse", json={"text": "do kilo ata 40 rupee"})
    body = client.get("/metrics").text
    assert 'rozzy_requests_total{path="/parse",status="200"}' in body
    assert "rozzy_request_latency_ms_count" in body
    assert "ata" not in body


def test_access_log_is_json_without_the_sentence(client, caplog):
    import logging
    with caplog.at_level(logging.INFO, logger="rozzy.access"):
        client.post("/v1/parse", json={"text": "do kilo ata 40 rupee"}, headers={"X-Request-ID": "abc123"})
    rec = [r for r in caplog.records if r.name == "rozzy.access"][-1]
    assert rec.fields["request_id"] == "abc123" and rec.fields["status"] == 200 and rec.fields["path"] == "/parse"
    assert "ata" not in str(rec.fields)


def test_ready_and_json_formatter(client):
    import json, logging
    from app.observability import JsonFormatter
    assert client.get("/v1/ready").json() == {"status": "ready"}
    line = JsonFormatter().format(logging.LogRecord("x", logging.INFO, "f", 1, "hello", None, None))
    assert json.loads(line)["msg"] == "hello"


# ---- Task 18: parse cache ----
def test_same_sentence_is_answered_from_the_cache_and_is_not_shared(client, monkeypatch):
    import app.main as m
    calls = []
    real = m.predict
    monkeypatch.setattr(m, "predict", lambda model, text: calls.append(text) or real(model, text))
    m._parse_frozen.cache_clear()
    a = client.post("/v1/parse", json={"text": "do kilo ata 40 rupee"}).json()
    b = client.post("/v1/parse", json={"text": "do kilo ata 40 rupee"}).json()
    assert a == b and len(calls) == 1
    a["items"].clear()                                  # changing a response never changes the cache
    assert client.post("/v1/parse", json={"text": "do kilo ata 40 rupee"}).json()["items"]


# ---- Task 20: remote feature flags ----
def test_config_gives_default_flags(client, monkeypatch):
    monkeypatch.delenv("ROZZY_FLAGS", raising=False)
    r = client.get("/v1/config")
    assert r.status_code == 200
    assert r.json() == {"flags": {"sync": True, "voice_v2": False}}


def test_config_flags_can_be_switched_and_junk_is_ignored(client, monkeypatch):
    monkeypatch.setenv("ROZZY_FLAGS", '{"sync": false, "voice_v2": "yes", "evil": true}')
    assert client.get("/v1/config").json() == {"flags": {"sync": False, "voice_v2": False}}
    monkeypatch.setenv("ROZZY_FLAGS", "not json")
    assert client.get("/v1/config").json()["flags"]["sync"] is True
